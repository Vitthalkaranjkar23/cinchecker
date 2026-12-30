import { Fragment, useMemo, useRef, useState } from 'react'
import {
  HARD_LINE_LIMIT,
  MAX_INPUT_BYTES,
  SOFT_LINE_LIMIT,
  buildResultsCsv,
  checkBatch,
} from './checker.js'

const PAGE_SIZE = 50

const SAMPLE_BATCH = `L17110MH1973PLC019786
U72900PN2020PTC123456
U72900TZ2021PTC456789
U72900TS2022OPC001234
U72900MR2026PTC000842
U72900OR2005PLC009876
U72900CG2020PTC123456
AAA-1234
AAA1234
X00000ZZ2099PVT000000
ABCDE1234F`

function BrandIcon() {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
      <path d="m9 12 2 2 4-4" />
    </svg>
  )
}

function CopyIcon({ copied }) {
  if (copied) {
    return (
      <svg
        width="14"
        height="14"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M20 6 9 17l-5-5" />
      </svg>
    )
  }
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect width="14" height="14" x="8" y="8" rx="2" ry="2" />
      <path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" />
    </svg>
  )
}

function DownloadIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="7 10 12 15 17 10" />
      <line x1="12" x2="12" y1="15" y2="3" />
    </svg>
  )
}

function SearchIcon() {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="11" cy="11" r="8" />
      <path d="m21 21-4.3-4.3" />
    </svg>
  )
}

function ChevronIcon({ open }) {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`chevron ${open ? 'chevron-open' : ''}`}
      aria-hidden="true"
    >
      <path d="m6 9 6 6 6-6" />
    </svg>
  )
}

function StatusBadge({ isValid }) {
  return (
    <span className={`badge ${isValid ? 'badge-valid' : 'badge-invalid'}`}>
      <span aria-hidden="true">{isValid ? '✓' : '✕'}</span>
      {isValid ? 'Valid' : 'Invalid'}
    </span>
  )
}

function DetailsList({ issues, notes }) {
  if (issues.length === 0 && notes.length === 0) {
    return <span className="muted-dash">—</span>
  }

  return (
    <div className="details-stack">
      {issues.length > 0 && (
        <ul className="issues-list">
          {issues.map((issue, idx) => (
            <li key={idx}>{issue}</li>
          ))}
        </ul>
      )}
      {notes.length > 0 && (
        <ul className="notes-list">
          {notes.map((note, idx) => (
            <li key={idx}>{note}</li>
          ))}
        </ul>
      )}
    </div>
  )
}

function SegmentStrip({ segments }) {
  if (!segments || segments.length === 0) return null
  return (
    <div className="segment-strip" aria-label="Code breakdown">
      {segments.map((seg, idx) => (
        <div
          key={idx}
          className={`segment ${
            seg.invalid
              ? 'segment-invalid'
              : seg.note
                ? 'segment-note'
                : 'segment-valid'
          }`}
        >
          <span className="segment-value">{seg.value}</span>
          <span className="segment-label">{seg.label}</span>
        </div>
      ))}
    </div>
  )
}

async function writeClipboard(value) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(value)
    return
  }
  const helper = document.createElement('textarea')
  helper.value = value
  helper.style.position = 'fixed'
  helper.style.opacity = '0'
  document.body.appendChild(helper)
  helper.select()
  document.execCommand('copy')
  document.body.removeChild(helper)
}

export default function App() {
  const [text, setText] = useState('')
  const [report, setReport] = useState(null)
  const [emptyNotice, setEmptyNotice] = useState(false)
  const [statusFilter, setStatusFilter] = useState('all')
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const [expandedKey, setExpandedKey] = useState(null)
  const [copiedId, setCopiedId] = useState(null)
  const [copyBanner, setCopyBanner] = useState('')

  const textareaRef = useRef(null)
  const resultsTopRef = useRef(null)
  const copyTimerRef = useRef(null)

  const liveCount = useMemo(() => {
    if (!text.trim()) return 0
    return text.split(/\r\n|\r|\n/).reduce((count, line) => (line.trim() ? count + 1 : count), 0)
  }, [text])

  function runCheck(inputText) {
    const outcome = checkBatch(inputText)
    setPage(1)
    setExpandedKey(null)
    setStatusFilter('all')
    setQuery('')

    if (outcome.meta.byteLimitExceeded) {
      setEmptyNotice(false)
      setReport(outcome)
      return
    }

    if (outcome.summary.total === 0) {
      setEmptyNotice(true)
      setReport(null)
      return
    }

    setEmptyNotice(false)
    setReport(outcome)
  }

  function handleSubmit(event) {
    event.preventDefault()
    runCheck(text)
  }

  function handleKeyDown(event) {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      event.preventDefault()
      runCheck(text)
    }
  }

  function handleLoadSample() {
    setText(SAMPLE_BATCH)
    runCheck(SAMPLE_BATCH)
  }

  function handleClear() {
    setText('')
    setReport(null)
    setEmptyNotice(false)
    setStatusFilter('all')
    setQuery('')
    setExpandedKey(null)
    setPage(1)
    textareaRef.current?.focus()
  }

  function flashCopy(id, message) {
    clearTimeout(copyTimerRef.current)
    setCopiedId(id)
    setCopyBanner(message || '')
    copyTimerRef.current = setTimeout(() => {
      setCopiedId(null)
      setCopyBanner('')
    }, 1800)
  }

  async function handleCopySingle(key, value) {
    try {
      await writeClipboard(value)
      flashCopy(key, '')
    } catch {
      flashCopy(key, '')
    }
  }

  async function handleCopyBulk(kind) {
    if (!report) return
    const list = report.results
      .filter((row) => (kind === 'valid' ? row.isValid : !row.isValid))
      .map((row) => (kind === 'valid' ? row.canonical : row.fullInput))
    if (list.length === 0) return
    try {
      await writeClipboard(list.join('\n'))
      flashCopy(
        `bulk-${kind}`,
        `Copied ${list.length.toLocaleString()} ${kind} ${list.length === 1 ? 'entry' : 'entries'}.`,
      )
    } catch {
      setCopyBanner('Clipboard unavailable — please copy manually.')
    }
  }

  function handleDownloadCsv() {
    if (!report || report.results.length === 0) return
    const csv = buildResultsCsv(report.results)
    const blob = new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `cin-llpin-check-${new Date().toISOString().slice(0, 10)}.csv`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  function changeStatusFilter(next) {
    setStatusFilter(next)
    setPage(1)
    setExpandedKey(null)
  }

  function changePage(nextPage) {
    setPage(nextPage)
    setExpandedKey(null)
    resultsTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const validWithNotesCount = useMemo(() => {
    if (!report) return 0
    return report.results.reduce(
      (count, row) => (row.isValid && row.notes.length > 0 ? count + 1 : count),
      0,
    )
  }, [report])

  const filteredResults = useMemo(() => {
    if (!report) return []
    const q = query.trim().toLowerCase()
    return report.results.filter((row) => {
      if (statusFilter === 'valid' && !row.isValid) return false
      if (statusFilter === 'invalid' && row.isValid) return false
      if (!q) return true
      const haystack = [
        row.fullInput,
        row.canonical,
        row.entityType,
        row.listing,
        row.state,
        row.year,
        row.companyType,
        row.issues.join(' '),
        row.notes.join(' '),
      ]
        .join(' ')
        .toLowerCase()
      return haystack.includes(q)
    })
  }, [report, statusFilter, query])

  const totalPages = Math.max(1, Math.ceil(filteredResults.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const startIndex = (safePage - 1) * PAGE_SIZE
  const visibleRows = filteredResults.slice(startIndex, startIndex + PAGE_SIZE)

  return (
    <div className="page">
      <header className="header">
        <div className="brand">
          <span className="brand-mark">
            <BrandIcon />
          </span>
          <div>
            <h1>CIN &amp; LLPIN Checker</h1>
            <p className="subtitle">
              Bulk-check Indian company CINs and LLPINs on phone or laptop — instant and private.
            </p>
          </div>
        </div>
        <span className="privacy-pill">
          <span className="privacy-dot" aria-hidden="true" />
          100% browser-side &middot; No data uploaded
        </span>
      </header>

      <main>
        <form className="card input-card no-print" onSubmit={handleSubmit}>
          <div className="input-head">
            <label htmlFor="id-input" className="input-label">
              Paste CINs or LLPINs <span className="label-hint">(one per line)</span>
            </label>
            <span className="count-pill" aria-live="polite">
              {liveCount.toLocaleString()} {liveCount === 1 ? 'entry' : 'entries'}
            </span>
          </div>

          <textarea
            ref={textareaRef}
            id="id-input"
            className="input-textarea"
            rows={7}
            spellCheck={false}
            autoCapitalize="characters"
            autoCorrect="off"
            placeholder={'L17110MH1973PLC019786\nU72900PN2020PTC123456\nAAA-1234'}
            value={text}
            onKeyDown={handleKeyDown}
            onChange={(event) => {
              setText(event.target.value)
              if (emptyNotice) setEmptyNotice(false)
            }}
          />

          <div className="input-actions">
            <p className="format-hint">
              CIN: <code>L/U</code> + 5 digits + state + year + type + 6 digits &middot; LLPIN: <code>AAA-1234</code>
              <span className="kbd-hint"> &middot; Press <kbd>Ctrl</kbd>+<kbd>Enter</kbd> to check</span>
            </p>
            <div className="btn-group">
              <button type="button" className="btn-ghost" onClick={handleLoadSample}>
                Try sample
              </button>
              {text.length > 0 && (
                <button type="button" className="btn-ghost" onClick={handleClear}>
                  Clear
                </button>
              )}
              <button type="submit" className="btn-primary">
                Check
              </button>
            </div>
          </div>
        </form>

        {emptyNotice && (
          <div className="notice notice-info no-print" role="status">
            Paste at least one CIN or LLPIN above, or click <strong>Try sample</strong> to see how results look.
          </div>
        )}

        {report?.meta.byteLimitExceeded && (
          <div className="notice notice-warn no-print" role="alert">
            Input is larger than {MAX_INPUT_BYTES / (1024 * 1024)} MB. Please split your list into smaller batches and check again.
          </div>
        )}

        {!report && !emptyNotice && (
          <div className="empty-guide card no-print">
            <div className="guide-grid">
              <div>
                <p className="guide-title">For CAs &amp; lawyers</p>
                <p className="guide-copy">
                  Catches typos, wrong length, OCR lookalikes (<code>O</code> vs <code>0</code>), duplicates, and accidental PAN/GSTIN/DIN pastes.
                </p>
              </div>
              <div>
                <p className="guide-title">Up-to-date MCA codes</p>
                <p className="guide-copy">
                  Includes <code>PN</code>, <code>TZ</code>, <code>TG</code>, <code>TS</code>, legacy codes (<code>OR</code>, <code>UR</code>), and Feb 2026 RoC codes (<code>DC</code>, <code>ME</code>, <code>MR</code>, <code>UW</code>, <code>WR</code>).
                </p>
              </div>
              <div>
                <p className="guide-title">Share &amp; export</p>
                <p className="guide-copy">
                  Filter valid or invalid rows, copy clean lists, download a CSV, or print straight to PDF.
                </p>
              </div>
            </div>
          </div>
        )}

        {report && !report.meta.byteLimitExceeded && (
          <section
            ref={resultsTopRef}
            className="results-section"
            aria-label="Validation results"
          >
            {report.meta.hardLimitExceeded && (
              <div className="notice notice-warn no-print" role="alert">
                Only the first {HARD_LINE_LIMIT.toLocaleString()} lines were checked to keep your browser fast. Split the remaining lines into another batch.
              </div>
            )}

            {!report.meta.hardLimitExceeded && report.meta.softLimitExceeded && (
              <div className="notice notice-info no-print" role="status">
                Large list ({report.meta.totalLinesInput.toLocaleString()} lines, above {SOFT_LINE_LIMIT.toLocaleString()}). Showing {PAGE_SIZE} rows per page.
              </div>
            )}

            {/* Clickable Summary / Filter Cards */}
            <div className="kpi-grid" role="group" aria-label="Filter by status">
              <button
                type="button"
                className={`kpi-card ${statusFilter === 'all' ? 'kpi-active' : ''}`}
                aria-pressed={statusFilter === 'all'}
                onClick={() => changeStatusFilter('all')}
              >
                <span className="kpi-label">Total Checked</span>
                <span className="kpi-value">{report.summary.total.toLocaleString()}</span>
                {report.summary.blankLines > 0 ? (
                  <span className="kpi-sub">
                    {report.summary.blankLines.toLocaleString()} blank skipped
                  </span>
                ) : (
                  <span className="kpi-sub">All entries</span>
                )}
              </button>

              <button
                type="button"
                className={`kpi-card kpi-valid ${statusFilter === 'valid' ? 'kpi-active' : ''}`}
                aria-pressed={statusFilter === 'valid'}
                onClick={() => changeStatusFilter('valid')}
              >
                <span className="kpi-label">Valid</span>
                <span className="kpi-value">{report.summary.valid.toLocaleString()}</span>
                <span className="kpi-sub">
                  {validWithNotesCount > 0
                    ? `${validWithNotesCount.toLocaleString()} with note`
                    : 'Format & codes OK'}
                </span>
              </button>

              <button
                type="button"
                className={`kpi-card kpi-invalid ${statusFilter === 'invalid' ? 'kpi-active' : ''}`}
                aria-pressed={statusFilter === 'invalid'}
                onClick={() => changeStatusFilter('invalid')}
              >
                <span className="kpi-label">Invalid</span>
                <span className="kpi-value">{report.summary.invalid.toLocaleString()}</span>
                <span className="kpi-sub">
                  {report.summary.invalid > 0 ? 'Needs review' : 'No errors found'}
                </span>
              </button>
            </div>

            {/* Search + Bulk Actions Toolbar */}
            <div className="toolbar no-print">
              <div className="search-wrap">
                <SearchIcon />
                <input
                  type="search"
                  className="search-input"
                  placeholder="Search code, state, year, type, or issue…"
                  aria-label="Filter results"
                  value={query}
                  onChange={(event) => {
                    setQuery(event.target.value)
                    setPage(1)
                    setExpandedKey(null)
                  }}
                />
              </div>
              <div className="toolbar-actions">
                <button
                  type="button"
                  className="btn-tool"
                  disabled={report.summary.valid === 0}
                  onClick={() => handleCopyBulk('valid')}
                >
                  <CopyIcon copied={copiedId === 'bulk-valid'} />
                  {copiedId === 'bulk-valid' ? 'Copied' : 'Copy valid'}
                </button>
                <button
                  type="button"
                  className="btn-tool"
                  disabled={report.summary.invalid === 0}
                  onClick={() => handleCopyBulk('invalid')}
                >
                  <CopyIcon copied={copiedId === 'bulk-invalid'} />
                  {copiedId === 'bulk-invalid' ? 'Copied' : 'Copy invalid'}
                </button>
                <button
                  type="button"
                  className="btn-tool"
                  onClick={handleDownloadCsv}
                >
                  <DownloadIcon />
                  CSV
                </button>
              </div>
            </div>

            {copyBanner && (
              <div className="toast no-print" role="status" aria-live="polite">
                {copyBanner}
              </div>
            )}

            {filteredResults.length === 0 ? (
              <div className="card empty-filter">
                <p>No entries match your current filter.</p>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => {
                    setStatusFilter('all')
                    setQuery('')
                    setPage(1)
                  }}
                >
                  Reset filters
                </button>
              </div>
            ) : (
              <>
                {/* Desktop / Laptop table */}
                <div className="table-wrap">
                  <table className="results-table">
                    <thead>
                      <tr>
                        <th className="col-num">#</th>
                        <th className="col-code">Input</th>
                        <th className="col-status">Status</th>
                        <th>Entity</th>
                        <th>Listed</th>
                        <th>State</th>
                        <th>Year</th>
                        <th>Company Type</th>
                        <th className="col-details">Issues / Notes</th>
                      </tr>
                    </thead>
                    <tbody>
                      {visibleRows.map((row) => {
                        const rowKey = `${row.lineNumber}-${row.canonical}`
                        const isOpen = expandedKey === rowKey
                        const canExpand = row.segments && row.segments.length > 0
                        return (
                          <Fragment key={rowKey}>
                            <tr
                              className={`${row.isValid ? 'row-valid' : 'row-invalid'} ${
                                isOpen ? 'row-expanded' : ''
                              }`}
                            >
                              <td className="col-num">{row.lineNumber}</td>
                              <td className="col-code">
                                <div className="code-cell">
                                  {canExpand ? (
                                    <button
                                      type="button"
                                      className="expand-btn"
                                      aria-expanded={isOpen}
                                      title="Show segment breakdown"
                                      onClick={() => setExpandedKey(isOpen ? null : rowKey)}
                                    >
                                      <ChevronIcon open={isOpen} />
                                      <span
                                        className="code-text"
                                        title={row.truncated ? row.fullInput : undefined}
                                      >
                                        {row.input}
                                      </span>
                                    </button>
                                  ) : (
                                    <span
                                      className="code-text code-plain"
                                      title={row.truncated ? row.fullInput : undefined}
                                    >
                                      {row.input}
                                    </span>
                                  )}
                                  <button
                                    type="button"
                                    className="icon-copy-btn no-print"
                                    aria-label={`Copy ${row.canonical || row.fullInput}`}
                                    title={copiedId === rowKey ? 'Copied!' : 'Copy code'}
                                    onClick={() =>
                                      handleCopySingle(
                                        rowKey,
                                        row.isValid ? row.canonical : row.fullInput,
                                      )
                                    }
                                  >
                                    <CopyIcon copied={copiedId === rowKey} />
                                  </button>
                                </div>
                              </td>
                              <td className="col-status">
                                <StatusBadge isValid={row.isValid} />
                              </td>
                              <td>{row.entityType}</td>
                              <td>{row.listing}</td>
                              <td>{row.state}</td>
                              <td className="tabular">{row.year}</td>
                              <td>{row.companyType}</td>
                              <td className="col-details">
                                <DetailsList issues={row.issues} notes={row.notes} />
                              </td>
                            </tr>
                            {isOpen && canExpand && (
                              <tr className="breakdown-row no-print">
                                <td colSpan={9}>
                                  <SegmentStrip segments={row.segments} />
                                </td>
                              </tr>
                            )}
                          </Fragment>
                        )
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Phone stacked cards */}
                <div className="cards-list">
                  {visibleRows.map((row) => {
                    const rowKey = `${row.lineNumber}-${row.canonical}`
                    const isOpen = expandedKey === rowKey
                    const canExpand = row.segments && row.segments.length > 0
                    return (
                      <article
                        key={rowKey}
                        className={`result-card ${row.isValid ? 'card-valid' : 'card-invalid'}`}
                      >
                        <div className="result-card-head">
                          <div className="result-card-id">
                            <span className="line-tag">Line {row.lineNumber}</span>
                            <div className="code-cell">
                              <span
                                className="code-text"
                                title={row.truncated ? row.fullInput : undefined}
                              >
                                {row.input}
                              </span>
                              <button
                                type="button"
                                className="icon-copy-btn no-print"
                                aria-label={`Copy ${row.canonical || row.fullInput}`}
                                onClick={() =>
                                  handleCopySingle(
                                    rowKey,
                                    row.isValid ? row.canonical : row.fullInput,
                                  )
                                }
                              >
                                <CopyIcon copied={copiedId === rowKey} />
                              </button>
                            </div>
                          </div>
                          <StatusBadge isValid={row.isValid} />
                        </div>

                        <dl className="meta-grid">
                          <div>
                            <dt>Entity</dt>
                            <dd>{row.entityType}</dd>
                          </div>
                          <div>
                            <dt>Listed</dt>
                            <dd>{row.listing}</dd>
                          </div>
                          <div>
                            <dt>State</dt>
                            <dd>{row.state}</dd>
                          </div>
                          <div>
                            <dt>Year</dt>
                            <dd className="tabular">{row.year}</dd>
                          </div>
                          <div className="meta-full">
                            <dt>Company Type</dt>
                            <dd>{row.companyType}</dd>
                          </div>
                        </dl>

                        {(row.issues.length > 0 || row.notes.length > 0) && (
                          <div className="result-card-details">
                            <DetailsList issues={row.issues} notes={row.notes} />
                          </div>
                        )}

                        {canExpand && (
                          <div className="card-breakdown no-print">
                            <button
                              type="button"
                              className="breakdown-toggle"
                              aria-expanded={isOpen}
                              onClick={() => setExpandedKey(isOpen ? null : rowKey)}
                            >
                              <ChevronIcon open={isOpen} />
                              {isOpen ? 'Hide breakdown' : 'Show code breakdown'}
                            </button>
                            {isOpen && <SegmentStrip segments={row.segments} />}
                          </div>
                        )}
                      </article>
                    )
                  })}
                </div>

                {totalPages > 1 && (
                  <nav className="pagination no-print" aria-label="Results pagination">
                    <button
                      type="button"
                      className="btn-secondary"
                      disabled={safePage === 1}
                      onClick={() => changePage(safePage - 1)}
                    >
                      Previous
                    </button>
                    <span className="page-info">
                      Page {safePage} of {totalPages}{' '}
                      <span className="page-range">
                        ({startIndex + 1}–{Math.min(startIndex + PAGE_SIZE, filteredResults.length)} of{' '}
                        {filteredResults.length.toLocaleString()})
                      </span>
                    </span>
                    <button
                      type="button"
                      className="btn-secondary"
                      disabled={safePage === totalPages}
                      onClick={() => changePage(safePage + 1)}
                    >
                      Next
                    </button>
                  </nav>
                )}
              </>
            )}
          </section>
        )}

        {/* Compact Reference Guide */}
        <details className="card ref-guide no-print">
          <summary>Quick guide: How to read a CIN or LLPIN</summary>
          <div className="ref-guide-body">
            <div className="ref-block">
              <p className="ref-title">CIN — 21 characters</p>
              <p className="ref-example">
                <code>L</code> &middot; <code>17110</code> &middot; <code>MH</code> &middot;{' '}
                <code>1973</code> &middot; <code>PLC</code> &middot; <code>019786</code>
              </p>
              <p className="ref-desc">
                Listing status (<code>L</code> Listed / <code>U</code> Unlisted), 5-digit industry (NIC) code, 2-letter state/RoC code, 4-digit year, 3-letter company type (<code>PTC</code>, <code>PLC</code>, <code>OPC</code>, <code>GOI</code>, <code>SGC</code>, <code>NPL</code>, …), and 6-digit registration number.
              </p>
            </div>
            <div className="ref-block">
              <p className="ref-title">LLPIN — 8 characters</p>
              <p className="ref-example">
                <code>AAA</code>-<code>1234</code>
              </p>
              <p className="ref-desc">
                3 sequential letters, a hyphen, and 4 digits (<code>0001–9999</code>). Unlike a CIN, an LLPIN does not encode listing status, state, or year of incorporation.
              </p>
            </div>
          </div>
        </details>
      </main>

      <footer className="footer">
        Format and MCA code validation only — does not check live MCA registration or Active/Struck-off status.
      </footer>
    </div>
  )
}
