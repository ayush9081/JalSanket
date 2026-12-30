"""Bilingual weather/risk analysis helper.

Two interchangeable back-ends:

* ``ai_generated`` — an optional OpenAI-compatible chat-completions endpoint
  configured through ``AI_API_KEY`` / ``AI_API_BASE_URL`` / ``AI_MODEL``.
* ``rule_based_fallback`` — a deterministic, bilingual (English / हिंदी) helper
  built from the same rainfall numbers. It is always used when no key is set,
  or when the AI provider times out, is rate-limited or returns unusable text.

Every result is clearly labelled with ``source_label`` and is framed as
informational, prototype guidance — never an official warning.
"""

from __future__ import annotations

import json
import logging
import re
import threading
import time
from typing import Any
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

from app.config import settings
from app.services.weather_service import RISK_THRESHOLDS, THUNDERSTORM_CODES

logger = logging.getLogger("jalsanket.ai")

RISK_LEVEL_LABELS = {
    "en": {"low": "Low", "moderate": "Moderate", "elevated": "Elevated"},
    "hi": {"low": "कम", "moderate": "मध्यम", "elevated": "बढ़ा हुआ"},
}

_LANGUAGE_NAMES = {"en": "English", "hi": "Hindi (Devanagari script)"}

_cache_lock = threading.Lock()
_analysis_cache: dict[tuple[Any, ...], tuple[float, dict[str, Any]]] = {}
MAX_CACHE_ENTRIES = 128


def clear_analysis_cache() -> None:
    with _cache_lock:
        _analysis_cache.clear()


def _normalize_language(language: str | None) -> str:
    return "hi" if str(language or "").lower().startswith("hi") else "en"


def _fmt(value: Any, digits: int = 1, suffix: str = "") -> str:
    if value is None:
        return "—"
    try:
        return f"{float(value):.{digits}f}{suffix}"
    except (TypeError, ValueError):
        return "—"


# ---------------------------------------------------------------------------
# Rule-based bilingual fallback
# ---------------------------------------------------------------------------
def _band_24h(value: float) -> str | None:
    if value >= RISK_THRESHOLDS["very_heavy_24h_mm"]:
        return "very_heavy"
    if value >= RISK_THRESHOLDS["heavy_24h_mm"]:
        return "heavy"
    if value >= RISK_THRESHOLDS["moderate_24h_mm"]:
        return "moderate"
    return None


_EN_BAND = {"moderate": "moderate", "heavy": "heavy", "very_heavy": "very heavy"}
_HI_BAND = {"moderate": "मध्यम", "heavy": "भारी", "very_heavy": "बहुत भारी"}


def _risk_reasons_en(rainfall: dict[str, Any], current: dict[str, Any]) -> list[str]:
    last24 = float(rainfall.get("last_24h_mm") or 0.0)
    next24 = float(rainfall.get("next_24h_mm") or 0.0)
    peak = float(rainfall.get("peak_hourly_next_24h_mm") or 0.0)
    code = current.get("weather_code")
    parts: list[str] = []

    band = _band_24h(last24)
    if band:
        parts.append(
            f"Rainfall in the last 24 hours ({last24:.1f} mm) is in the {_EN_BAND[band]} range."
        )
    band = _band_24h(next24)
    if band:
        parts.append(
            f"Forecast rainfall for the next 24 hours ({next24:.1f} mm) is in the {_EN_BAND[band]} range."
        )
    if peak >= RISK_THRESHOLDS["intense_hourly_mm"]:
        parts.append(
            f"Peak hourly rainfall is forecast at {peak:.1f} mm/h, which can quickly waterlog low-lying streets."
        )
    elif peak >= RISK_THRESHOLDS["heavy_hourly_mm"]:
        parts.append(f"Peak hourly rainfall is forecast at {peak:.1f} mm/h.")
    if isinstance(code, (int, float)) and int(code) in THUNDERSTORM_CODES:
        parts.append(
            "A thunderstorm is reported right now, which can bring sudden intense bursts."
        )
    if not parts:
        parts.append(
            "Rainfall in the last 24 hours, the forecast for the next 24 hours, and hourly "
            "intensity are all below the first threshold."
        )
    return parts


def _risk_reasons_hi(rainfall: dict[str, Any], current: dict[str, Any]) -> list[str]:
    last24 = float(rainfall.get("last_24h_mm") or 0.0)
    next24 = float(rainfall.get("next_24h_mm") or 0.0)
    peak = float(rainfall.get("peak_hourly_next_24h_mm") or 0.0)
    code = current.get("weather_code")
    parts: list[str] = []

    band = _band_24h(last24)
    if band:
        parts.append(
            f"पिछले 24 घंटों की बारिश ({last24:.1f} मिमी) {_HI_BAND[band]} श्रेणी में है।"
        )
    band = _band_24h(next24)
    if band:
        parts.append(
            f"अगले 24 घंटों में {next24:.1f} मिमी बारिश का अनुमान है, जो {_HI_BAND[band]} श्रेणी में है।"
        )
    if peak >= RISK_THRESHOLDS["intense_hourly_mm"]:
        parts.append(
            f"अधिकतम प्रति घंटा बारिश की तीव्रता {peak:.1f} मिमी/घंटा अनुमानित है, "
            "जिससे निचले इलाकों में जलभराव तेजी से हो सकता है।"
        )
    elif peak >= RISK_THRESHOLDS["heavy_hourly_mm"]:
        parts.append(f"अधिकतम प्रति घंटा बारिश {peak:.1f} मिमी/घंटा अनुमानित है।")
    if isinstance(code, (int, float)) and int(code) in THUNDERSTORM_CODES:
        parts.append(
            "अभी गरज-चमक के साथ बारिश दर्ज हुई है, जिससे अचानक तेज बौछारें आ सकती हैं।"
        )
    if not parts:
        parts.append(
            "पिछले 24 घंटों की बारिश, अगले 24 घंटों का अनुमान और प्रति घंटा तीव्रता, "
            "तीनों पहली सीमा से नीचे हैं।"
        )
    return parts


def _summary_en(
    area: str, current: dict[str, Any], rainfall: dict[str, Any], data_source: str
) -> str:
    temp = current.get("temperature_c")
    feels = current.get("apparent_temperature_c")
    hum = current.get("humidity_pct")
    last24 = float(rainfall.get("last_24h_mm") or 0.0)
    next24 = float(rainfall.get("next_24h_mm") or 0.0)

    condition_piece = ""
    if temp is not None:
        condition_piece = f"the temperature is about {float(temp):.0f}°C"
        if feels is not None:
            condition_piece += f" (feels like {float(feels):.0f}°C)"
        if hum is not None:
            condition_piece += f" with humidity near {float(hum):.0f}%"

    if data_source == "fallback_estimate":
        lead = (
            f"Live weather data could not be reached, so this is a labelled seasonal estimate "
            f"for {area} — not live weather."
        )
        assumed = (
            f"about {last24:.1f} mm of rain in the last 24 hours and {next24:.1f} mm over the next 24 hours"
        )
        if condition_piece:
            return f"{lead} It roughly assumes {condition_piece}, {assumed}."
        return f"{lead} It assumes {assumed}."

    lead = f"Right now in {area}, " + (
        condition_piece if condition_piece else "current conditions are unavailable"
    )
    return (
        f"{lead}. In the last 24 hours, about {last24:.1f} mm of rain was recorded, and "
        f"{next24:.1f} mm is forecast for the next 24 hours."
    )


def _summary_hi(
    area: str, current: dict[str, Any], rainfall: dict[str, Any], data_source: str
) -> str:
    temp = current.get("temperature_c")
    feels = current.get("apparent_temperature_c")
    hum = current.get("humidity_pct")
    last24 = float(rainfall.get("last_24h_mm") or 0.0)
    next24 = float(rainfall.get("next_24h_mm") or 0.0)

    if data_source == "fallback_estimate":
        lead = (
            f"लाइव मौसम डेटा उपलब्ध नहीं हो सका, इसलिए यह {area} के लिए एक लेबल किया गया "
            "मौसमी अनुमान है — लाइव मौसम नहीं।"
        )
        if temp is not None:
            piece = f"अनुमान के अनुसार तापमान करीब {float(temp):.0f}°C"
            if feels is not None:
                piece += f" (महसूस {float(feels):.0f}°C)"
            if hum is not None:
                piece += f" और नमी करीब {float(hum):.0f}%"
            piece += (
                f" है; पिछले 24 घंटों में करीब {last24:.1f} मिमी और अगले 24 घंटों में "
                f"{next24:.1f} मिमी बारिश हो सकती है।"
            )
            return f"{lead} {piece}"
        return (
            f"{lead} अनुमान के अनुसार पिछले 24 घंटों में करीब {last24:.1f} मिमी और अगले 24 घंटों में "
            f"{next24:.1f} मिमी बारिश हो सकती है।"
        )

    if temp is not None:
        piece = f"तापमान करीब {float(temp):.0f}°C है"
        if feels is not None:
            piece += f" (महसूस {float(feels):.0f}°C)"
        if hum is not None:
            piece += f" और नमी करीब {float(hum):.0f}% है"
    else:
        piece = "मौसम की जानकारी उपलब्ध नहीं है"
    return (
        f"{area} में अभी {piece}। पिछले 24 घंटों में करीब {last24:.1f} मिमी बारिश दर्ज हुई है "
        f"और अगले 24 घंटों में {next24:.1f} मिमी बारिश का अनुमान है।"
    )


def _explanation_en(
    risk: dict[str, Any], rainfall: dict[str, Any], current: dict[str, Any], data_source: str
) -> str:
    level_label = RISK_LEVEL_LABELS["en"].get(risk.get("level_key", "low"), "Low")
    header = (
        f"The prototype risk indicator is {level_label} "
        f"(priority score {risk.get('score', 0)} of {risk.get('max_score', 9)})."
    )
    reasons = " ".join(_risk_reasons_en(rainfall, current))
    tail = "This indicator comes from simple rainfall thresholds and is not an official flood warning."
    if data_source == "fallback_estimate":
        tail += " It is also based on a seasonal estimate, not live weather observations."
    return f"{header} {reasons} {tail}"


def _explanation_hi(
    risk: dict[str, Any], rainfall: dict[str, Any], current: dict[str, Any], data_source: str
) -> str:
    level_label = RISK_LEVEL_LABELS["hi"].get(risk.get("level_key", "low"), "कम")
    header = (
        f"प्रोटोटाइप जोखिम संकेतक {level_label} है "
        f"(प्राथमिकता स्कोर {risk.get('score', 0)}/{risk.get('max_score', 9)})।"
    )
    reasons = " ".join(_risk_reasons_hi(rainfall, current))
    tail = "यह संकेतक सरल बारिश सीमाओं पर आधारित है और कोई आधिकारिक बाढ़ चेतावनी नहीं है।"
    if data_source == "fallback_estimate":
        tail += " यह मौसमी अनुमान पर आधारित है, लाइव मौसम अवलोकन पर नहीं।"
    return f"{header} {reasons} {tail}"


_TIPS_EN = {
    "official": (
        "Follow official warnings from local authorities and emergency services — "
        "this prototype is not an official alert."
    ),
    "water": (
        "Never walk, cycle, or drive through flood water; turn around and choose higher ground."
    ),
    "kit": (
        "Keep your phone charged, and keep a torch, drinking water, medicines, and "
        "important documents ready."
    ),
    "monitor": "Check the weather forecast again later today before you travel.",
    "low_lying": (
        "Avoid low-lying roads, underpasses, and riverbanks if rain continues."
    ),
    "neighbours": (
        "Check on elderly neighbours and family members, and agree on a meeting point."
    ),
    "shelter": (
        "Be ready to move to higher ground or a relief shelter if water starts rising."
    ),
    "power": (
        "Move documents and valuables to higher shelves, and switch off electricity "
        "if water enters your home."
    ),
    "gobag": (
        "Keep a go-bag ready with water, medicines, a torch, a power bank, and some cash."
    ),
}

_TIPS_HI = {
    "official": (
        "स्थानीय प्रशासन और आपातकालीन सेवाओं की आधिकारिक चेतावनियों का पालन करें — "
        "यह प्रोटोटाइप आधिकारिक चेतावनी नहीं है।"
    ),
    "water": (
        "बाढ़ के पानी में कभी पैदल, साइकिल या वाहन से न जाएं; वापस मुड़ें और ऊंची जगह चुनें।"
    ),
    "kit": (
        "फोन चार्ज रखें और टॉर्च, पीने का पानी, दवाइयां व जरूरी दस्तावेज़ तैयार रखें।"
    ),
    "monitor": "आज यात्रा करने से पहले मौसम का पूर्वानुमान फिर से देखें।",
    "low_lying": "बारिश जारी रहने पर निचली सड़कों, अंडरपास और नदी किनारों से बचें।",
    "neighbours": (
        "बुजुर्ग पड़ोसियों और परिवार के सदस्यों का हाल जानें और मिलने की एक जगह तय करें।"
    ),
    "shelter": "पानी बढ़ने पर ऊंची जगह या राहत शिविर में जाने के लिए तैयार रहें।",
    "power": (
        "दस्तावेज़ और कीमती सामान ऊंचे रखें, और घर में पानी घुसने पर बिजली बंद कर दें।"
    ),
    "gobag": (
        "पानी, दवाइयों, टॉर्च, पावर बैंक और कुछ नकदी के साथ एक इमरजेंसी बैग तैयार रखें।"
    ),
}


def _tips(level_key: str, language: str) -> list[str]:
    table = _TIPS_HI if language == "hi" else _TIPS_EN
    keys = ["official", "water", "kit", "monitor"]
    if level_key in ("moderate", "elevated"):
        keys += ["low_lying", "neighbours"]
    if level_key == "elevated":
        keys += ["shelter", "power", "gobag"]
    return [table[key] for key in keys]


def _rule_based_analysis(
    *, area_name: str | None, weather: dict[str, Any], risk: dict[str, Any], language: str
) -> dict[str, Any]:
    lang = _normalize_language(language)
    current = weather.get("current") or {}
    rainfall = weather.get("rainfall") or {}
    data_source = str(weather.get("data_source") or "fallback_estimate")
    level_key = str(risk.get("level_key") or "low")
    default_area = "आपका क्षेत्र" if lang == "hi" else "your area"
    area = (area_name or "").strip() or default_area

    if lang == "hi":
        return {
            "simple_summary": _summary_hi(area, current, rainfall, data_source),
            "risk_explanation": _explanation_hi(risk, rainfall, current, data_source),
            "preparedness_tips": _tips(level_key, lang),
            "source_label": "rule_based_fallback",
        }
    return {
        "simple_summary": _summary_en(area, current, rainfall, data_source),
        "risk_explanation": _explanation_en(risk, rainfall, current, data_source),
        "preparedness_tips": _tips(level_key, lang),
        "source_label": "rule_based_fallback",
    }


# ---------------------------------------------------------------------------
# Optional OpenAI-compatible provider
# ---------------------------------------------------------------------------
def _chat_completions_url() -> str:
    base = settings.ai_api_base_url.strip().rstrip("/")
    if base.endswith("/chat/completions"):
        return base
    return f"{base}/chat/completions"


def _system_prompt(language: str) -> str:
    language_name = _LANGUAGE_NAMES[language]
    return (
        "You are the flood-preparedness explainer inside JalSanket, a student prototype. "
        f"Write for residents in simple, calm, plain language in {language_name}. "
        "Use ONLY the weather numbers, risk indicator and location in the JSON provided by the user. "
        "Do not invent rainfall values, warnings, shelter names, phone numbers or statistics. "
        "Never describe the risk indicator as an official flood warning; call it a prototype signal. "
        "If data_source is 'fallback_estimate', state clearly that the weather numbers are a labelled "
        "seasonal estimate and not live weather. "
        "Return ONLY a JSON object with exactly these keys: "
        '"simple_summary" (string, 2-3 sentences), '
        '"risk_explanation" (string, 2-4 sentences explaining why the level is low/moderate/elevated), '
        '"preparedness_tips" (array of 4 to 6 short, actionable safety tips). '
        f"All text must be written in {language_name}."
    )


def _ai_payload(weather: dict[str, Any], risk: dict[str, Any], location: dict[str, Any]) -> dict[str, Any]:
    current = weather.get("current") or {}
    rainfall = weather.get("rainfall") or {}
    return {
        "location": {
            "area_name": location.get("area_name"),
            "lat": location.get("lat"),
            "lng": location.get("lng"),
        },
        "data_source": weather.get("data_source"),
        "current": {
            "temperature_c": current.get("temperature_c"),
            "apparent_temperature_c": current.get("apparent_temperature_c"),
            "humidity_pct": current.get("humidity_pct"),
            "condition": current.get("condition_label"),
            "weather_code": current.get("weather_code"),
        },
        "rainfall": {
            "last_24h_mm": rainfall.get("last_24h_mm"),
            "next_24h_mm": rainfall.get("next_24h_mm"),
            "peak_hourly_next_24h_mm": rainfall.get("peak_hourly_next_24h_mm"),
            "max_probability_next_24h_pct": rainfall.get("max_probability_next_24h_pct"),
        },
        "risk_indicator": {
            "level": risk.get("level"),
            "level_key": risk.get("level_key"),
            "score": risk.get("score"),
            "max_score": risk.get("max_score"),
            "factors": risk.get("factors"),
            "thresholds": risk.get("thresholds"),
            "note": "Prototype indicator from simple rainfall thresholds; not an official flood warning.",
        },
    }


def _extract_json_object(text: str) -> dict[str, Any] | None:
    cleaned = text.strip()
    if cleaned.startswith("```"):
        cleaned = re.sub(r"^```[a-zA-Z]*\s*", "", cleaned)
        cleaned = re.sub(r"\s*```$", "", cleaned)
    try:
        data = json.loads(cleaned)
    except json.JSONDecodeError:
        start, end = cleaned.find("{"), cleaned.rfind("}")
        if start == -1 or end <= start:
            return None
        try:
            data = json.loads(cleaned[start : end + 1])
        except json.JSONDecodeError:
            return None
    return data if isinstance(data, dict) else None


def _try_ai_analysis(
    *, location: dict[str, Any], weather: dict[str, Any], risk: dict[str, Any], language: str
) -> dict[str, Any] | None:
    """Call the configured OpenAI-compatible endpoint; return None on any issue."""
    if not settings.ai_enabled:
        return None

    body = {
        "model": settings.ai_model,
        "messages": [
            {"role": "system", "content": _system_prompt(language)},
            {
                "role": "user",
                "content": json.dumps(
                    _ai_payload(weather, risk, location), ensure_ascii=False
                ),
            },
        ],
        "temperature": 0.3,
        "max_tokens": 800,
    }
    request = Request(
        _chat_completions_url(),
        data=json.dumps(body).encode("utf-8"),
        headers={
            "Content-Type": "application/json",
            "Accept": "application/json",
            "Authorization": f"Bearer {settings.ai_api_key.strip()}",
            "User-Agent": "JalSanketPrototype/0.2 (local development)",
        },
        method="POST",
    )
    try:
        with urlopen(request, timeout=settings.ai_timeout_seconds) as response:  # noqa: S310
            payload = json.loads(response.read().decode("utf-8"))
        content = payload["choices"][0]["message"]["content"]
        if not isinstance(content, str) or not content.strip():
            raise ValueError("Empty AI completion.")
        data = _extract_json_object(content)
        if data is None:
            raise ValueError("AI completion was not valid JSON.")
    except HTTPError as exc:
        # 429 (rate limit) and all other HTTP errors fall back gracefully.
        logger.warning("AI provider returned HTTP %s; using rule-based fallback.", exc.code)
        return None
    except (URLError, TimeoutError, OSError, ValueError, KeyError, IndexError, TypeError, json.JSONDecodeError) as exc:
        logger.warning("AI provider call failed (%s); using rule-based fallback.", exc)
        return None

    simple_summary = data.get("simple_summary")
    risk_explanation = data.get("risk_explanation")
    tips = data.get("preparedness_tips")
    if not isinstance(simple_summary, str) or len(simple_summary.strip()) < 15:
        return None
    if not isinstance(risk_explanation, str) or len(risk_explanation.strip()) < 15:
        return None
    if isinstance(tips, str):
        tips = [tips]
    if not isinstance(tips, list):
        return None
    cleaned_tips = [
        str(tip).strip()[:320]
        for tip in tips
        if isinstance(tip, (str, int, float)) and str(tip).strip()
    ][:6]
    if len(cleaned_tips) < 2:
        return None

    return {
        "simple_summary": simple_summary.strip()[:900],
        "risk_explanation": risk_explanation.strip()[:1500],
        "preparedness_tips": cleaned_tips,
        "source_label": "ai_generated",
    }


# ---------------------------------------------------------------------------
# Public entry point
# ---------------------------------------------------------------------------
def generate_analysis(
    *,
    location: dict[str, Any],
    weather: dict[str, Any],
    risk: dict[str, Any],
    language: str = "en",
) -> dict[str, Any]:
    """Return plain-language analysis with a clear ``source_label``.

    Tries the optional AI provider first (when configured) and falls back to
    the deterministic rule-based helper on any failure or rate limit.
    """
    lang = _normalize_language(language)
    area_name = (location.get("area_name") or "").strip() or None
    rainfall = weather.get("rainfall") or {}
    current = weather.get("current") or {}
    key = (
        lang,
        (area_name or "").lower(),
        round(float(location.get("lat") or 0.0), 3),
        round(float(location.get("lng") or 0.0), 3),
        weather.get("data_source"),
        risk.get("level_key"),
        risk.get("score"),
        round(float(rainfall.get("last_24h_mm") or 0.0), 1),
        round(float(rainfall.get("next_24h_mm") or 0.0), 1),
        round(float(rainfall.get("peak_hourly_next_24h_mm") or 0.0), 1),
        current.get("weather_code"),
    )
    now = time.monotonic()
    with _cache_lock:
        cached = _analysis_cache.get(key)
    if cached is not None and now - cached[0] < settings.weather_cache_ttl_seconds:
        return cached[1]

    analysis = None
    if settings.ai_enabled:
        analysis = _try_ai_analysis(
            location={"area_name": area_name, "lat": location.get("lat"), "lng": location.get("lng")},
            weather=weather,
            risk=risk,
            language=lang,
        )
    if analysis is None:
        analysis = _rule_based_analysis(
            area_name=area_name, weather=weather, risk=risk, language=lang
        )

    with _cache_lock:
        if len(_analysis_cache) >= MAX_CACHE_ENTRIES:
            _analysis_cache.clear()
        _analysis_cache[key] = (now, analysis)
    return analysis
