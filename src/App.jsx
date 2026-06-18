import { Routes, Route, Link } from 'react-router-dom'
import Home from './pages/Home'
import Chapter from './pages/Chapter'
import './App.css'

function Header() {
  return (
    <header className="site-header">
      <div className="header-inner">
        <Link to="/" className="site-logo">
          📖 <span>赤心巡天</span>
        </Link>
      </div>
    </header>
  )
}

function Footer() {
  return (
    <footer className="site-footer">
      <p>本站仅供学习交流使用，请支持正版阅读</p>
    </footer>
  )
}

function App() {
  return (
    <>
      <Header />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/chapter/:index" element={<Chapter />} />
      </Routes>
      <Footer />
    </>
  )
}

export default App
