import { useState, useEffect, useMemo } from 'react'
import { Link } from 'react-router-dom'

const PAGE_SIZE = 100

export default function Home() {
  const [book, setBook] = useState(null)
  const [catalog, setCatalog] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)

  useEffect(() => {
    Promise.all([
      fetch('/data/book.json').then(r => r.ok ? r.json() : null).catch(() => null),
      fetch('/data/catalog.json').then(r => r.ok ? r.json() : []).catch(() => []),
    ]).then(([bookData, catalogData]) => {
      setBook(bookData)
      setCatalog(catalogData)
      setLoading(false)
    })
  }, [])

  const filtered = useMemo(() => {
    if (!search.trim()) return catalog
    const q = search.trim().toLowerCase()
    return catalog.filter(ch => ch.title.toLowerCase().includes(q))
  }, [catalog, search])

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  const pageChapters = filtered.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE
  )

  if (loading) {
    return (
      <div className="loading">
        <div className="loading-spinner" />
        <p>加载中...</p>
      </div>
    )
  }

  if (!book && catalog.length === 0) {
    return (
      <div className="empty-state">
        <h2>📚 暂无数据</h2>
        <p>请先运行爬取脚本获取小说数据：</p>
        <p><code>node scripts/crawl.mjs</code></p>
        <p style={{ marginTop: '16px', fontSize: '13px' }}>
          爬取完成后刷新页面即可看到内容
        </p>
      </div>
    )
  }

  return (
    <div className="app-container">
      {/* Book Info */}
      <section className="book-hero">
        <h1>{book?.title || '赤心巡天'}</h1>
        <div className="book-meta">
          <span>作者：{book?.author || '情何以甚'}</span>
          <span>修真武侠</span>
        </div>
        <p className="book-desc">
          {book?.description || '上古时代，妖族绝迹。近古时代，龙族消失。神道大昌的时代已经如烟，飞剑绝巅的时代终究沉沦……'}
        </p>
        <div className="book-stats">
          <div className="stat-item">
            <div className="stat-value">{catalog.length}</div>
            <div className="stat-label">章节数</div>
          </div>
          <div className="stat-item">
            <div className="stat-value">{book?.crawlTime?.slice(0, 10) || '-'}</div>
            <div className="stat-label">更新时间</div>
          </div>
        </div>
      </section>

      {/* Chapter List */}
      <section className="chapter-section">
        <div className="section-header">
          <h2 className="section-title">目录</h2>
          <input
            className="chapter-search"
            type="text"
            placeholder="搜索章节..."
            value={search}
            onChange={e => { setSearch(e.target.value); setPage(1) }}
          />
        </div>

        <div className="chapter-grid">
          {pageChapters.map((ch, i) => {
            const globalIdx = catalog.indexOf(ch)
            return (
              <Link
                key={ch.id || i}
                to={`/chapter/${globalIdx}`}
                className="chapter-item"
              >
                <span className="chapter-index">{globalIdx + 1}</span>
                {ch.title}
              </Link>
            )
          })}
        </div>

        {totalPages > 1 && (
          <div className="pagination">
            <button
              className="page-btn"
              disabled={currentPage <= 1}
              onClick={() => setPage(p => p - 1)}
            >
              ← 上一页
            </button>
            <span className="page-info">
              {currentPage} / {totalPages}
            </span>
            <button
              className="page-btn"
              disabled={currentPage >= totalPages}
              onClick={() => setPage(p => p + 1)}
            >
              下一页 →
            </button>
          </div>
        )}
      </section>
    </div>
  )
}
