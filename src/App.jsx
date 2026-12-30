import { useRef, useState } from 'react'
import {
  HARD_LINE_LIMIT,
  MAX_INPUT_BYTES,
  SOFT_LINE_LIMIT,
  checkBatch,
} from './checker.js'

const PAGE_SIZE = 50
const PLACEHOLDER = `L17110MH1973PLC019786
U72900PN2020PTC123456
AAA-1234`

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

export default function App() {
  const [text, setText] = useState('')
  const [report, setReport] = useState(null)
  const [emptyNotice, setEmptyNotice] = useState(false)
  const [page, setPage] = useState(1)
  const resultsTopRef = useRef(null)

  function handleCheck(event) {
    event.preventDefault()
    const outcome = checkBatch(text)
    setPage(1)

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

  function changePage(nextPage) {
    setPage(nextPage)
    resultsTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const results = report?.results ?? []
  const totalPages = Math.max(1, Math.ceil(results.length / PAGE_SIZE))
  const startIndex = (page - 1) * PAGE_SIZE
  const visibleRows = results.slice(startIndex, startIndex + PAGE_SIZE)

  return (
    <div className="page">
      <header className="header">
        <div>
          <h1>CIN &amp; LLPIN Checker</h1>
          <p className="subtitle">
            Check Indian company CINs and LLPINs in bulk — clear, instant, and private.
          </p>
        </div>
        <span className="privacy-pill">Runs only in your browser</span>
      </header>

      <main>
        <form className="card input-card" onSubmit={handleCheck}>
          <label htmlFor="id-input" className="input-label">
            Paste CINs or LLPINs <span className="label-hint">(one per line)</span>
          </label>
          <textarea
            id="id-input"
            className="input-textarea"
            rows={7}
            spellCheck={false}
            autoCapitalize="characters"
            autoCorrect="off"
            placeholder={PLACEHOLDER}
            value={text}
            onChange={(event) => {
              setText(event.target.value)
              if (emptyNotice) setEmptyNotice(false)
            }}
          />
          <div className="input-actions">
            <p className="format-hint">
              CIN: 21 characters (e.g. <code>L17110MH1973PLC019786</code>) &middot; LLPIN: 3 letters, hyphen, 4 digits (e.g. <code>AAA-1234</code>)
            </p>
            <button type="submit" className="btn-primary">
              Check
            </button>
          </div>
        </form>

        {emptyNotice && (
          <div className="notice notice-info" role="status">
            Paste at least one CIN or LLPIN and click Check.
          </div>
        )}

        {report?.meta.byteLimitExceeded && (
          <div className="notice notice-warn" role="alert">
            Input is larger than {MAX_INPUT_BYTES / (1024 * 1024)} MB. Please split your list into smaller batches and check again.
          </div>
        )}

        {report && !report.meta.byteLimitExceeded && (
          <section
            ref={resultsTopRef}
            className="results-section"
            aria-label="Validation results"
          >
            {report.meta.hardLimitExceeded && (
              <div className="notice notice-warn" role="alert">
                Only the first {HARD_LINE_LIMIT.toLocaleString()} lines were checked to keep your browser responsive. Split the rest into another batch.
              </div>
            )}

            {!report.meta.hardLimitExceeded && report.meta.softLimitExceeded && (
              <div className="notice notice-info" role="status">
                Large list detected ({report.meta.totalLinesInput.toLocaleString()} lines, above {SOFT_LINE_LIMIT.toLocaleString()}). Results are shown {PAGE_SIZE} per page.
              </div>
            )}

            <div className="summary-bar" role="status" aria-live="polite">
              <div className="stat">
                <span className="stat-label">Total</span>
                <span className="stat-value">{report.summary.total.toLocaleString()}</span>
              </div>
              <div className="stat stat-valid">
                <span className="stat-label">Valid</span>
                <span className="stat-value">{report.summary.valid.toLocaleString()}</span>
              </div>
              <div className="stat stat-invalid">
                <span className="stat-label">Invalid</span>
                <span className="stat-value">{report.summary.invalid.toLocaleString()}</span>
              </div>
              {report.summary.blankLines > 0 && (
                <div className="stat stat-muted">
                  <span className="stat-label">Blank skipped</span>
                  <span className="stat-value">{report.summary.blankLines.toLocaleString()}</span>
                </div>
              )}
            </div>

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
                  {visibleRows.map((row) => (
                    <tr
                      key={`${row.lineNumber}-${row.canonical}`}
                      className={row.isValid ? 'row-valid' : 'row-invalid'}
                    >
                      <td className="col-num">{row.lineNumber}</td>
                      <td className="col-code">
                        <span
                          className="code-text"
                          title={row.truncated ? row.fullInput : undefined}
                        >
                          {row.input}
                        </span>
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
                  ))}
                </tbody>
              </table>
            </div>

            {/* Phone stacked cards */}
            <div className="cards-list">
              {visibleRows.map((row) => (
                <article
                  key={`${row.lineNumber}-${row.canonical}`}
                  className={`result-card ${row.isValid ? 'card-valid' : 'card-invalid'}`}
                >
                  <div className="result-card-head">
                    <div className="result-card-id">
                      <span className="line-tag">#{row.lineNumber}</span>
                      <span
                        className="code-text"
                        title={row.truncated ? row.fullInput : undefined}
                      >
                        {row.input}
                      </span>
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
                </article>
              ))}
            </div>

            {totalPages > 1 && (
              <nav className="pagination" aria-label="Results pagination">
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={page === 1}
                  onClick={() => changePage(page - 1)}
                >
                  Previous
                </button>
                <span className="page-info">
                  Page {page} of {totalPages}{' '}
                  <span className="page-range">
                    ({startIndex + 1}–{Math.min(startIndex + PAGE_SIZE, results.length)} of {results.length.toLocaleString()})
                  </span>
                </span>
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={page === totalPages}
                  onClick={() => changePage(page + 1)}
                >
                  Next
                </button>
              </nav>
            )}
          </section>
        )}
      </main>

      <footer className="footer">
        Format and MCA code validation only — does not check live MCA registration or Active/Struck-off status.
      </footer>
    </div>
  )
}
