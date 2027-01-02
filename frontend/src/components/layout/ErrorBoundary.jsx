import { Component } from 'react'

/**
 * Last-resort boundary so a render error in one screen never leaves the app
 * blank. It intentionally avoids router/context hooks so it still works if a
 * provider itself failed. Copy is bilingual and needs no i18n dependency.
 */
export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { failed: false }
  }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch(error, info) {
    // Keep diagnostics in the console for developers; never show raw errors.
    console.error('JalSanket UI error:', error, info?.componentStack)
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div
        role="alert"
        data-error-boundary="true"
        style={{
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '24px',
          background: '#f4f7f9',
          color: '#0f172a',
          fontFamily: 'system-ui, -apple-system, Segoe UI, Roboto, sans-serif',
        }}
      >
        <div
          style={{
            maxWidth: '440px',
            width: '100%',
            background: '#ffffff',
            border: '1px solid #dbe4ea',
            borderRadius: '20px',
            padding: '28px',
            textAlign: 'center',
            boxShadow: '0 12px 32px rgba(15, 23, 42, 0.08)',
          }}
        >
          <h1 style={{ fontSize: '22px', fontWeight: 700, margin: 0 }}>
            Something went wrong · कुछ गड़बड़ हो गई
          </h1>
          <p style={{ marginTop: '10px', fontSize: '14px', lineHeight: 1.6, color: '#475569' }}>
            This screen hit an unexpected error. Your data is safe. Reload to try again.
            <br />
            इस स्क्रीन पर अनपेक्षित त्रुटि हुई। आपका डेटा सुरक्षित है। फिर से कोशिश करने के लिए पेज
            रीलोड करें।
          </p>
          <p style={{ marginTop: '10px', fontSize: '13px', color: '#64748b' }}>
            In an emergency, call 112 · आपातकाल में 112 पर कॉल करें
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            style={{
              marginTop: '18px',
              width: '100%',
              border: 'none',
              borderRadius: '12px',
              padding: '12px 18px',
              background: '#0f766e',
              color: '#ffffff',
              fontSize: '15px',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Reload · रीलोड करें
          </button>
          <a
            href="/"
            style={{
              display: 'block',
              marginTop: '10px',
              fontSize: '13px',
              color: '#0f766e',
              fontWeight: 600,
              textDecoration: 'none',
            }}
          >
            Back to home · होम पर जाएँ
          </a>
        </div>
      </div>
    )
  }
}
