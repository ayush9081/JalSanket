import { Outlet } from 'react-router-dom'
import Navbar from './Navbar'
import Footer from './Footer'
import PageBackground from './PageBackground'

/** Layout for protected app pages: persistent navbar + page + footer. */
export default function AppLayout() {
  return (
    <div className="relative flex min-h-screen flex-col">
      <PageBackground />
      <div className="relative z-10 flex min-h-screen flex-col">
        <Navbar quickNav />
        <main className="flex-1">
          <Outlet />
        </main>
        <Footer />
      </div>
    </div>
  )
}
