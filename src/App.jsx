import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import {
  HARD_LINE_LIMIT,
  MAX_INPUT_BYTES,
  SOFT_LINE_LIMIT,
  buildResultsCsv,
  checkBatch,
} from './checker.js'

const PAGE_SIZE = 50
const MAX_INLINE_ERRORS = 5
const TYPING_IDLE_MS = 1000
const MAX_STYLED_GUTTER_LINES = 1500

function getCursorLine(value, selectionStart) {
  const pos = typeof selectionStart === 'number' ? selectionStart : value.length
  let line = 1
  for (let i = 0; i < pos; i += 1) {
    if (value.charCodeAt(i) === 10) line += 1
  }
  return line
}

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
  const [activeTypingLine, setActiveTypingLine] = useState(null)
  const [report, setReport] = useState(null)
  const [emptyNotice, setEmptyNotice] = useState(false)
  const [statusFilter, setStatusFilter] = useState('all')
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const [expandedKey, setExpandedKey] = useState(null)
  const [copiedId, setCopiedId] = useState(null)
  const [copyBanner, setCopyBanner] = useState('')

  const textareaRef = useRef(null)
  const gutterRef = useRef(null)
  const resultsTopRef = useRef(null)
  const copyTimerRef = useRef(null)
  const typingTimerRef = useRef(null)

  useEffect(() => {
    return () => {
      clearTimeout(typingTimerRef.current)
      clearTimeout(copyTimerRef.current)
    }
  }, [])

  const liveReport = useMemo(() => {
    if (!text.trim()) return null
    const outcome = checkBatch(text)
    if (outcome.meta.byteLimitExceeded) return null
    return outcome
  }, [text])

  const liveIssues = useMemo(() => {
    if (!liveReport) return []
    return liveReport.results.filter(
      (row) => !row.isValid && row.lineNumber !== activeTypingLine,
    )
  }, [liveReport, activeTypingLine])

  const visibleLiveIssues = liveIssues.slice(0, MAX_INLINE_ERRORS)
  const hiddenLiveIssueCount = liveIssues.length - visibleLiveIssues.length

  const lineCount = useMemo(() => {
    if (!text) return 3 // Matches the 3 placeholder lines
    let count = 1
    for (let i = 0; i < text.length; i += 1) {
      if (text.charCodeAt(i) === 10) count += 1
    }
    return count
  }, [text])

  const errorLineSet = useMemo(
    () => new Set(liveIssues.map((row) => row.lineNumber)),
    [liveIssues],
  )

  const plainGutterText = useMemo(() => {
    if (lineCount <= MAX_STYLED_GUTTER_LINES) return ''
    const nums = new Array(lineCount)
    for (let i = 0; i < lineCount; i += 1) nums[i] = i + 1
    return nums.join('\n')
  }, [lineCount])

  function syncGutterScroll() {
    if (gutterRef.current && textareaRef.current) {
      gutterRef.current.scrollTop = textareaRef.current.scrollTop
    }
  }

  function jumpToLine(lineNumber) {
    const el = textareaRef.current
    if (!el) return

    let start = 0
    let currentLine = 1
    while (currentLine < lineNumber && start < text.length) {
      const nextNl = text.indexOf('\n', start)
      if (nextNl === -1) break
      start = nextNl + 1
      currentLine += 1
    }
    const endNl = text.indexOf('\n', start)
    const end = endNl === -1 ? text.length : endNl

    el.focus()
    el.setSelectionRange(start, end)

    const lineHeight = parseFloat(getComputedStyle(el).lineHeight) || 26.4
    const targetTop = Math.max(0, (lineNumber - 2) * lineHeight)
    el.scrollTop = targetTop
    syncGutterScroll()
  }

  function runCheck(inputText) {
    clearTimeout(typingTimerRef.current)
    setActiveTypingLine(null)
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
    clearTimeout(typingTimerRef.current)
    setActiveTypingLine(null)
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
      setCopyBanner('Could not copy automatically.')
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
        <h1>
          CIN &amp; LLPIN <span className="accent-text">Checker</span>
        </h1>
        <p className="subtitle">
          Paste one Indian CIN or LLPIN per line to check format, listing status, state, year, and type.
        </p>
      </header>

      <main>
        <form className="panel input-panel no-print" onSubmit={handleSubmit}>
          <div className="editor-wrap">
            <div ref={gutterRef} className="line-gutter" aria-hidden="true">
              {lineCount <= MAX_STYLED_GUTTER_LINES ? (
                Array.from({ length: lineCount }, (_, idx) => {
                  const num = idx + 1
                  const hasError = text.length > 0 && errorLineSet.has(num)
                  return (
                    <span
                      key={num}
                      className={`line-num${hasError ? ' line-num-error' : ''}`}
                    >
                      {num}
                    </span>
                  )
                })
              ) : (
                <pre className="line-gutter-plain">{plainGutterText}</pre>
              )}
            </div>
            <textarea
              ref={textareaRef}
              id="id-input"
              aria-label="Paste CINs or LLPINs, one per line"
              className="input-textarea"
              rows={7}
              wrap="off"
              spellCheck={false}
              autoCapitalize="characters"
              autoCorrect="off"
              placeholder={'L17110MH1973PLC019786\nU72900PN2020PTC123456\nAAA-1234'}
              value={text}
              onKeyDown={handleKeyDown}
              onScroll={syncGutterScroll}
              onChange={(event) => {
                const nextText = event.target.value
                const cursorLine = getCursorLine(nextText, event.target.selectionStart)
                setText(nextText)
                if (emptyNotice) setEmptyNotice(false)

                clearTimeout(typingTimerRef.current)
                if (!nextText.trim()) {
                  setActiveTypingLine(null)
                  return
                }

                setActiveTypingLine(cursorLine)
                typingTimerRef.current = setTimeout(() => {
                  setActiveTypingLine(null)
                }, TYPING_IDLE_MS)
              }}
            />
          </div>

          {visibleLiveIssues.length > 0 && (
            <div className="live-errors" role="status" aria-live="polite">
              <ul className="live-errors-list">
                {visibleLiveIssues.map((row) => (
                  <li key={`${row.lineNumber}-${row.canonical}`}>
                    <button
                      type="button"
                      className="live-error-line"
                      onClick={() => jumpToLine(row.lineNumber)}
                      title={`Jump to line ${row.lineNumber}`}
                    >
                      Line {row.lineNumber}:
                    </button>{' '}
                    <span>{row.issues.join(' ')}</span>
                  </li>
                ))}
              </ul>
              {hiddenLiveIssueCount > 0 && (
                <p className="live-errors-more">
                  and {hiddenLiveIssueCount.toLocaleString()} more error
                  {hiddenLiveIssueCount === 1 ? '' : 's'}
                </p>
              )}
            </div>
          )}

          <div className="input-actions">
            <button type="submit" className="btn-primary">
              Check
            </button>
            <button type="button" className="btn-ghost" onClick={handleLoadSample}>
              Try sample
            </button>
            {text.length > 0 && (
              <button type="button" className="btn-ghost" onClick={handleClear}>
                Clear
              </button>
            )}
          </div>
        </form>

        {emptyNotice && (
          <div className="notice notice-info no-print" role="status">
            Paste at least one CIN or LLPIN above, or click <strong>Try sample</strong>.
          </div>
        )}

        {report?.meta.byteLimitExceeded && (
          <div className="notice notice-warn no-print" role="alert">
            Input is larger than {MAX_INPUT_BYTES / (1024 * 1024)} MB. Split your list into smaller batches and try again.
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
                Only the first {HARD_LINE_LIMIT.toLocaleString()} lines were checked. Split the rest into another batch.
              </div>
            )}

            {!report.meta.hardLimitExceeded && report.meta.softLimitExceeded && (
              <div className="notice notice-info no-print" role="status">
                Large list ({report.meta.totalLinesInput.toLocaleString()} lines, above {SOFT_LINE_LIMIT.toLocaleString()}). Showing {PAGE_SIZE} rows per page.
              </div>
            )}

            <div className="kpi-grid" role="group" aria-label="Filter by status">
              <button
                type="button"
                className={`kpi-card ${statusFilter === 'all' ? 'kpi-active' : ''}`}
                aria-pressed={statusFilter === 'all'}
                onClick={() => changeStatusFilter('all')}
              >
                <span className="kpi-label">Total</span>
                <span className="kpi-value">{report.summary.total.toLocaleString()}</span>
                <span className="kpi-sub">
                  {report.summary.blankLines > 0
                    ? `${report.summary.blankLines.toLocaleString()} blank skipped`
                    : 'All entries'}
                </span>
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
                    : 'Looks good'}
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
                  {report.summary.invalid > 0 ? 'Needs review' : 'No errors'}
                </span>
              </button>
            </div>

            <div className="toolbar no-print">
              <div className="search-wrap">
                <SearchIcon />
                <input
                  type="search"
                  className="search-input"
                  placeholder="Search code, state, year, type…"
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
              <div className="panel empty-filter">
                <p>No entries match your filter.</p>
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
                                      title="Show code breakdown"
                                      onClick={() => setExpandedKey(isOpen ? null : rowKey)}
                                    >
                                      <ChevronIcon open={isOpen} />
                                      <span
                                        className={`code-text${row.truncated ? ' code-long' : ''}`}
                                        title={row.truncated ? row.fullInput : undefined}
                                      >
                                        {row.input}
                                      </span>
                                    </button>
                                  ) : (
                                    <span
                                      className={`code-text code-plain${row.truncated ? ' code-long' : ''}`}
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

        <details className="panel ref-guide no-print">
          <summary>Quick guide: How to read a CIN or LLPIN</summary>
          <div className="ref-guide-body">
            <div className="ref-block">
              <p className="ref-title">CIN — 21 characters</p>
              <p className="ref-example">
                <code>L</code> &middot; <code>17110</code> &middot; <code>MH</code> &middot;{' '}
                <code>1973</code> &middot; <code>PLC</code> &middot; <code>019786</code>
              </p>
              <p className="ref-desc">
                Listing status (<code>L</code> / <code>U</code>), 5-digit NIC industry code, 2-letter state or RoC code, 4-digit year, 3-letter company type (<code>PTC</code>, <code>PLC</code>, <code>OPC</code>, <code>GOI</code>, <code>SGC</code>, <code>NPL</code>, …), and 6-digit registration number.
              </p>
            </div>
            <div className="ref-block">
              <p className="ref-title">LLPIN — 8 characters</p>
              <p className="ref-example">
                <code>AAA</code>-<code>1234</code>
              </p>
              <p className="ref-desc">
                3 letters, a hyphen, and 4 digits (<code>0001–9999</code>). An LLPIN does not encode listing status, state, or year of incorporation.
              </p>
            </div>
          </div>
        </details>
      </main>

      <footer className="footer">
        Checks only the format — does not confirm that the company or LLP exists.
      </footer>
    </div>
  )
}
