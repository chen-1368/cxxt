import { useState, useEffect, useCallback } from 'react'
import { useParams, Link, useNavigate } from 'react-router-dom'

/**
 * 章节导航条：上一章 / 目录 / 下一章
 *
 * 当对应位置没有章节时渲染为 disabled 状态，避免点击越界。
 */
function ChapterNav({ prev, next, prevTitle, nextTitle }) {
  const hasPrev = prev !== null && prev !== undefined
  const hasNext = next !== null && next !== undefined

  return (
    <nav className="chapter-nav">
      {hasPrev ? (
        <Link to={`/chapter/${prev}`} className="nav-btn">
          <div>
            <div className="nav-btn-label">上一章</div>
            <div className="nav-btn-text">{prevTitle || `第${prev + 1}章`}</div>
          </div>
        </Link>
      ) : (
        <div className="nav-btn disabled">
          <div>
            <div className="nav-btn-label">上一章</div>
            <div className="nav-btn-text">已是第一章</div>
          </div>
        </div>
      )}

      <div className="nav-center">
        <Link to="/" className="btn-catalog">目录</Link>
      </div>

      {hasNext ? (
        <Link to={`/chapter/${next}`} className="nav-btn" style={{ textAlign: 'right' }}>
          <div>
            <div className="nav-btn-label">下一章</div>
            <div className="nav-btn-text">{nextTitle || `第${next + 1}章`}</div>
          </div>
        </Link>
      ) : (
        <div className="nav-btn disabled" style={{ textAlign: 'right' }}>
          <div>
            <div className="nav-btn-label">下一章</div>
            <div className="nav-btn-text">已是最后一章</div>
          </div>
        </div>
      )}
    </nav>
  )
}

export default function Chapter() {
  const { index } = useParams()
  const navigate = useNavigate()
  const [chapter, setChapter] = useState(null)
  const [catalog, setCatalog] = useState([])
  const [fetchedIndex, setFetchedIndex] = useState(-1)
  const [hasError, setHasError] = useState(false)
  const [fontSize, setFontSize] = useState(() => {
    return parseInt(localStorage.getItem('fontSize') || '18')
  })

  const chapterIndex = parseInt(index)
  const loading = fetchedIndex !== chapterIndex && !hasError

  useEffect(() => {
    fetch('/data/catalog.json')
      .then(r => r.ok ? r.json() : [])
      .then(setCatalog)
      .catch(() => {})
  }, [])

  useEffect(() => {
    let cancelled = false
    const file = `${String(chapterIndex).padStart(5, '0')}.json`
    fetch(`/data/${file}`)
      .then(r => {
        if (!r.ok) throw new Error('Chapter not found')
        return r.json()
      })
      .then(data => {
        if (!cancelled) {
          setChapter(data)
          setFetchedIndex(chapterIndex)
          setHasError(false)
          window.scrollTo(0, 0)
        }
      })
      .catch(() => {
        if (!cancelled) {
          setFetchedIndex(chapterIndex)
          setHasError(true)
        }
      })
    return () => { cancelled = true }
  }, [chapterIndex])

  const changeFontSize = useCallback((delta) => {
    setFontSize(prev => {
      const next = Math.min(28, Math.max(14, prev + delta))
      localStorage.setItem('fontSize', String(next))
      return next
    })
  }, [])

  // Keyboard navigation
  useEffect(() => {
    const handler = (e) => {
      if (e.target.tagName === 'INPUT') return
      if (e.key === 'ArrowLeft' && chapter?.prev !== null && chapter?.prev !== undefined) {
        navigate(`/chapter/${chapter.prev}`)
      } else if (e.key === 'ArrowRight' && chapter?.next !== null && chapter?.next !== undefined) {
        navigate(`/chapter/${chapter.next}`)
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [chapter, navigate])

  if (loading) {
    return (
      <div className="loading">
        <div className="loading-spinner" />
        <p>加载中...</p>
      </div>
    )
  }

  if (!chapter && hasError) {
    return (
      <div className="empty-state">
        <h2>📖 章节未找到</h2>
        <p>该章节内容尚未下载</p>
        <p>
          <Link to="/">返回目录</Link>
        </p>
      </div>
    )
  }

  const paragraphs = chapter.content.split('\n').filter(p => p.trim())
  const prevTitle = chapter.prev !== null && chapter.prev !== undefined
    ? catalog[chapter.prev]?.title : null
  const nextTitle = chapter.next !== null && chapter.next !== undefined
    ? catalog[chapter.next]?.title : null

  return (
    <>
      <article className="chapter-page">
        <h1 className="chapter-title">{chapter.title}</h1>
        <ChapterNav
          prev={chapter.prev}
          next={chapter.next}
          prevTitle={prevTitle}
          nextTitle={nextTitle}
        />
        <div className="chapter-content" style={{ fontSize: `${fontSize}px` }}>
          {paragraphs.map((p, i) => (
            <p key={i}>{p}</p>
          ))}
        </div>

        <ChapterNav
          prev={chapter.prev}
          next={chapter.next}
          prevTitle={prevTitle}
          nextTitle={nextTitle}
        />
      </article>

      {/* Font size controls */}
      <div className="font-controls">
        <button className="font-btn" onClick={() => changeFontSize(-1)} title="缩小字体">
          A-
        </button>
        <button className="font-btn" onClick={() => changeFontSize(1)} title="放大字体">
          A+
        </button>
      </div>

      {/* Back to top */}
      <button
        className="back-to-top"
        onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
        title="回到顶部"
      >
        ↑
      </button>
    </>
  )
}
