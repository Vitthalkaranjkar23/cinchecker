import {
  COMPANY_TYPES,
  LISTING_STATUS,
  STATE_CODES,
  TYPE_TYPO_HINTS,
} from './codes.js'

export const SOFT_LINE_LIMIT = 5000
export const HARD_LINE_LIMIT = 25000
export const MAX_INPUT_BYTES = 2 * 1024 * 1024 // 2 MB
export const MIN_VALID_YEAR = 1857
export const WARN_MIN_YEAR = 1800
export const PREVIEW_MAX_LEN = 48

const INVISIBLE_CHARS_RE = /\uFEFF|\u200B|\u200C|\u200D|\u2060/g
const NBSP_RE = /\u00A0/g
const SMART_DASH_RE = /[\u2011\u2012\u2013\u2014\u2015\u2212]/g
const FULLWIDTH_ASCII_RE = /[\uFF01-\uFF5E]/g
const ASCII_LETTERS_RE = /^[A-Z]+$/
const ASCII_DIGITS_RE = /^[0-9]+$/
const NON_ASCII_RE = /[^\x20-\x7E]/

const PAN_RE = /^[A-Z]{5}[0-9]{4}[A-Z]$/
const GSTIN_RE = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/
const FCRN_RE = /^F[0-9]{4,5}$/
const DIN_RE = /^[0-9]{8}$/

const NEW_2026_STATES = new Set(['DC', 'ME', 'MR', 'UW', 'WR'])
const YEAR_2000_STATES = new Set(['JH', 'CT', 'UT', 'UR'])

function toAsciiFromFullwidth(str) {
  return str.replace(FULLWIDTH_ASCII_RE, (ch) =>
    String.fromCharCode(ch.charCodeAt(0) - 0xfee0),
  )
}

function truncatePreview(value) {
  if (value.length <= PREVIEW_MAX_LEN) {
    return { display: value, truncated: false }
  }
  return { display: `${value.slice(0, PREVIEW_MAX_LEN)}…`, truncated: true }
}

function normalizeLine(rawLine) {
  let cleaned = rawLine
    .replace(INVISIBLE_CHARS_RE, '')
    .replace(NBSP_RE, ' ')
    .trim()

  if (!cleaned) {
    return { isEmpty: true }
  }

  const hadFullwidth = FULLWIDTH_ASCII_RE.test(cleaned)
  FULLWIDTH_ASCII_RE.lastIndex = 0
  if (hadFullwidth) {
    cleaned = toAsciiFromFullwidth(cleaned)
  }

  // Strip trailing comma/semicolon and wrapping quotes common when copying from CSV/Excel.
  let stripped = cleaned.replace(/[;,]+$/, '').trim()
  if (
    stripped.length >= 2 &&
    ((stripped.startsWith('"') && stripped.endsWith('"')) ||
      (stripped.startsWith("'") && stripped.endsWith("'")))
  ) {
    stripped = stripped.slice(1, -1).trim()
  }
  if (!stripped) {
    return { isEmpty: true }
  }

  const hadSmartDash = SMART_DASH_RE.test(stripped)
  SMART_DASH_RE.lastIndex = 0
  if (hadSmartDash) {
    stripped = stripped.replace(SMART_DASH_RE, '-')
  }

  const hadLowercase = /[a-z]/.test(stripped)
  const upper = stripped.toUpperCase()
  const compact = upper.replace(/\s+/g, '')
  const hadInternalSpaces = compact.length !== upper.length
  const hasNonAscii = NON_ASCII_RE.test(upper)

  return {
    isEmpty: false,
    rawTrimmed: cleaned,
    upper,
    compact,
    hadLowercase,
    hadSmartDash,
    hadInternalSpaces,
    hadFullwidth,
    hasNonAscii,
  }
}

function findNonAsciiPositions(text) {
  const positions = []
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i)
    if (code < 0x20 || code > 0x7e) {
      positions.push(i + 1)
    }
  }
  return positions
}

function digitLookalikeHint(segment) {
  if (segment.includes('O')) return " (letter 'O' found — did you mean digit '0'?)"
  if (segment.includes('I') || segment.includes('L')) {
    return " (letter 'I' or 'L' found — did you mean digit '1'?)"
  }
  return ''
}

function letterLookalikeHint(segment) {
  if (segment.includes('0')) return " (digit '0' found — did you mean letter 'O'?)"
  if (segment.includes('1')) return " (digit '1' found — did you mean letter 'I'?)"
  return ''
}

function buildEmptyRow(lineNumber, norm) {
  const { display, truncated } = truncatePreview(norm.rawTrimmed)
  return {
    lineNumber,
    input: display,
    fullInput: norm.rawTrimmed,
    canonical: norm.compact,
    truncated,
    isValid: false,
    entityType: '—',
    listing: '—',
    state: '—',
    year: '—',
    companyType: '—',
    segments: [],
    issues: [],
    notes: [],
  }
}

function parseCin(lineNumber, norm, currentYear) {
  const row = buildEmptyRow(lineNumber, norm)
  row.entityType = 'Company'

  const code = norm.compact
  const issues = []
  const notes = []

  if (norm.hadInternalSpaces) notes.push('Extra spaces ignored.')
  if (norm.hadLowercase) notes.push('Converted to uppercase.')
  if (norm.hadFullwidth) notes.push('Full-width characters normalized.')
  if (norm.hasNonAscii) {
    const pos = findNonAsciiPositions(code).slice(0, 5)
    issues.push(
      `Contains non-English/unusual character(s) at position ${pos.join(', ')}.`,
    )
  }

  if (code.length !== 21) {
    const diff = 21 - code.length
    const detail =
      diff > 0
        ? `missing ${diff} character${diff === 1 ? '' : 's'}`
        : `${Math.abs(diff)} extra character${Math.abs(diff) === 1 ? '' : 's'}`
    issues.push(`Length is ${code.length} instead of 21 (${detail}).`)
  }

  // Extract segments safely whenever enough characters exist so users see every error at once.
  const listingChar = code.slice(0, 1)
  const nic = code.slice(1, 6)
  const stateCode = code.slice(6, 8)
  const yearStr = code.slice(8, 12)
  const typeCode = code.slice(12, 15)
  const serial = code.slice(15)

  // 1. Listing status (pos 1)
  let listingBad = false
  if (listingChar) {
    if (LISTING_STATUS[listingChar]) {
      row.listing = LISTING_STATUS[listingChar]
    } else {
      listingBad = true
      issues.push(
        `Character 1 '${listingChar}': expected 'L' (Listed) or 'U' (Unlisted).`,
      )
    }
  }

  // 2. NIC industry code (pos 2-6)
  let nicBad = false
  if (code.length >= 6) {
    if (!ASCII_DIGITS_RE.test(nic)) {
      nicBad = true
      issues.push(
        `Characters 2–6 '${nic}': industry (NIC) code must be 5 digits${digitLookalikeHint(nic)}.`,
      )
    } else if (nic === '00000') {
      nicBad = true
      issues.push('Characters 2–6 (NIC code) cannot be 00000.')
    }
  } else {
    nicBad = true
  }

  // 3. State / RoC code (pos 7-8)
  let parsedState = null
  let stateBad = false
  if (code.length >= 8) {
    if (!ASCII_LETTERS_RE.test(stateCode)) {
      stateBad = true
      issues.push(
        `Characters 7–8 '${stateCode}': state code must be 2 letters${letterLookalikeHint(stateCode)}.`,
      )
    } else if (STATE_CODES[stateCode]) {
      parsedState = STATE_CODES[stateCode]
      row.state = `${parsedState.name} (${stateCode})`
      if (parsedState.status === 'uncertain' || parsedState.status === 'legacy') {
        notes.push(parsedState.note)
      }
    } else {
      stateBad = true
      row.state = `Unknown (${stateCode})`
      issues.push(`Characters 7–8 '${stateCode}': unrecognized state/RoC code.`)
    }
  } else {
    stateBad = true
  }

  // 4. Year of incorporation (pos 9-12)
  let parsedYear = null
  let yearBad = false
  if (code.length >= 12) {
    if (!ASCII_DIGITS_RE.test(yearStr)) {
      yearBad = true
      issues.push(
        `Characters 9–12 '${yearStr}': incorporation year must be 4 digits${digitLookalikeHint(yearStr)}.`,
      )
    } else {
      const y = Number(yearStr)
      row.year = yearStr
      if (y > currentYear) {
        yearBad = true
        issues.push(
          `Characters 9–12: year ${yearStr} is in the future (current year: ${currentYear}).`,
        )
      } else if (y < WARN_MIN_YEAR) {
        yearBad = true
        issues.push(
          `Characters 9–12: year ${yearStr} is invalid (earliest Indian company records start around ${MIN_VALID_YEAR}).`,
        )
      } else {
        parsedYear = y
        if (y < MIN_VALID_YEAR) {
          notes.push(
            `Unusually early year (${yearStr}); MCA records typically begin in ${MIN_VALID_YEAR}.`,
          )
        }
      }
    }
  } else {
    yearBad = true
  }

  // 5. Company type code (pos 13-15)
  let parsedType = null
  let typeBad = false
  if (code.length >= 15) {
    if (!ASCII_LETTERS_RE.test(typeCode)) {
      typeBad = true
      issues.push(
        `Characters 13–15 '${typeCode}': company type must be 3 letters${letterLookalikeHint(typeCode)}.`,
      )
    } else if (COMPANY_TYPES[typeCode]) {
      parsedType = COMPANY_TYPES[typeCode]
      row.companyType = `${parsedType.name} (${typeCode})`
      if (parsedType.status === 'uncertain') {
        notes.push(parsedType.note)
      }
    } else if (TYPE_TYPO_HINTS[typeCode]) {
      typeBad = true
      row.companyType = `Unknown (${typeCode})`
      issues.push(
        `Characters 13–15 '${typeCode}': unrecognized company type — did you mean '${TYPE_TYPO_HINTS[typeCode]}'?`,
      )
    } else {
      typeBad = true
      row.companyType = `Unknown (${typeCode})`
      issues.push(
        `Characters 13–15 '${typeCode}': unrecognized company type code.`,
      )
    }
  } else {
    typeBad = true
  }

  // 6. Registration serial number (pos 16-21)
  let serialBad = false
  if (code.length === 21) {
    if (!ASCII_DIGITS_RE.test(serial)) {
      serialBad = true
      issues.push(
        `Characters 16–21 '${serial}': registration number must be 6 digits${digitLookalikeHint(serial)}.`,
      )
    } else if (serial === '000000') {
      serialBad = true
      issues.push('Characters 16–21 (registration number) cannot be 000000.')
    }
  } else {
    serialBad = true
    if (code.length > 15 && serial.length > 0 && !ASCII_DIGITS_RE.test(serial)) {
      issues.push(
        `Trailing registration part '${serial}': must be 6 digits${digitLookalikeHint(serial)}.`,
      )
    }
  }

  row.segments = [
    { label: 'Listing', value: listingChar || '—', invalid: listingBad },
    { label: 'Industry (NIC)', value: nic || '—', invalid: nicBad },
    {
      label: 'State / RoC',
      value: stateCode || '—',
      invalid: stateBad,
      note: parsedState?.status === 'uncertain',
    },
    { label: 'Year', value: yearStr || '—', invalid: yearBad },
    {
      label: 'Type',
      value: typeCode || '—',
      invalid: typeBad,
      note: parsedType?.status === 'uncertain',
    },
    { label: 'Serial No.', value: serial || '—', invalid: serialBad },
  ]

  // Helpful cross-field notes (never flip Valid -> Invalid on their own).
  if (parsedType && typeCode === 'OPC' && listingChar === 'L') {
    notes.push('OPCs are not normally listed — double-check L vs U.')
  }
  if (parsedType && typeCode === 'NPL' && listingChar === 'L') {
    notes.push('Section 8 / Not-for-Profit companies are rarely listed.')
  }
  if (parsedType && typeCode === 'OPC' && parsedYear !== null && parsedYear < 2014) {
    notes.push('OPC was introduced in 2014 (Companies Act, 2013) — verify year.')
  }
  if (parsedState && parsedYear !== null) {
    if (NEW_2026_STATES.has(stateCode) && parsedYear < 2026) {
      notes.push(
        `RoC code ${stateCode} started in Feb 2026 — verify year or check for RoC shift.`,
      )
    } else if (
      (stateCode === 'TS' || stateCode === 'TG') &&
      parsedYear < 2014
    ) {
      notes.push(
        'Telangana formed in 2014 — older year may reflect a code update or office shift.',
      )
    } else if (YEAR_2000_STATES.has(stateCode) && parsedYear < 2000) {
      notes.push(
        `State code ${stateCode} corresponds to a state formed in 2000 — may reflect a shift or update.`,
      )
    }
  }

  row.issues = issues
  row.notes = notes
  row.isValid = issues.length === 0
  return row
}

function parseLlpin(lineNumber, norm) {
  const row = buildEmptyRow(lineNumber, norm)
  row.entityType = 'LLP'
  row.listing = 'N/A'
  row.state = '—'
  row.year = '—'
  row.companyType = 'Limited Liability Partnership'

  const compact = norm.compact
  const issues = []
  const notes = []

  if (norm.hadInternalSpaces) notes.push('Extra spaces ignored.')
  if (norm.hadLowercase) notes.push('Converted to uppercase.')
  if (norm.hadSmartDash) notes.push('Typographic dash normalized to hyphen (-).')
  if (norm.hadFullwidth) notes.push('Full-width characters normalized.')
  if (norm.hasNonAscii) {
    const pos = findNonAsciiPositions(compact).slice(0, 5)
    issues.push(
      `Contains non-English/unusual character(s) at position ${pos.join(', ')}.`,
    )
  }

  // Missing hyphen: AAA1234 -> accept as Valid with a small formatting note (unless 0000).
  const missingHyphenMatch = /^([A-Z]{3})([0-9]{4})$/.exec(compact)
  if (missingHyphenMatch) {
    const [, prefix, digits] = missingHyphenMatch
    row.canonical = `${prefix}-${digits}`
    const zeroBad = digits === '0000'
    if (zeroBad) {
      issues.push('LLPIN number cannot be 0000 (MCA starts at 0001).')
    } else {
      notes.push(`Missing hyphen — standard format is ${prefix}-${digits}.`)
      notes.push('State, year, and listing status are not encoded in an LLPIN.')
    }
    row.segments = [
      { label: 'Series', value: prefix, invalid: false },
      { label: 'Hyphen', value: 'missing', invalid: false, note: true },
      { label: 'Number', value: digits, invalid: zeroBad },
    ]
    row.issues = issues
    row.notes = notes
    row.isValid = issues.length === 0
    return row
  }

  // Strict format: AAA-1234
  const strictMatch = /^([A-Z]{3})-([0-9]{4})$/.exec(compact)
  if (strictMatch) {
    const [, prefix, digits] = strictMatch
    row.canonical = `${prefix}-${digits}`
    const zeroBad = digits === '0000'
    if (zeroBad) {
      issues.push('LLPIN number cannot be 0000 (MCA starts at 0001).')
    } else {
      notes.push('State, year, and listing status are not encoded in an LLPIN.')
    }
    row.segments = [
      { label: 'Series', value: prefix, invalid: false },
      { label: 'Separator', value: '-', invalid: false },
      { label: 'Number', value: digits, invalid: zeroBad },
    ]
    row.issues = issues
    row.notes = notes
    row.isValid = issues.length === 0
    return row
  }

  // Detailed diagnostics for malformed LLPINs.
  if (compact.includes('--')) {
    issues.push('Contains double hyphen (--) — use a single hyphen like AAA-1234.')
  } else if (/[/_]/.test(compact)) {
    issues.push("Wrong separator — use a hyphen '-' like AAA-1234.")
  }

  const splitMatch = /^([A-Z0-9]+)[-_/]([A-Z0-9]+)$/.exec(compact)
  if (splitMatch) {
    const [, left, right] = splitMatch
    if (left.length !== 3) {
      issues.push(
        `Prefix '${left}' has ${left.length} character${left.length === 1 ? '' : 's'} instead of 3 letters.`,
      )
    } else if (!ASCII_LETTERS_RE.test(left)) {
      issues.push(
        `Prefix '${left}' must be 3 letters${letterLookalikeHint(left)}.`,
      )
    }

    if (right.length !== 4) {
      issues.push(
        `Number '${right}' has ${right.length} character${right.length === 1 ? '' : 's'} instead of 4 digits.`,
      )
    } else if (!ASCII_DIGITS_RE.test(right)) {
      issues.push(
        `Number '${right}' must be 4 digits${digitLookalikeHint(right)}.`,
      )
    } else if (right === '0000') {
      issues.push('LLPIN number cannot be 0000 (MCA starts at 0001).')
    }
  } else if (issues.length === 0) {
    issues.push(
      `Invalid LLPIN format (${compact.length} chars). Expected 3 letters, hyphen, 4 digits (e.g., AAA-1234).`,
    )
  }

  row.issues = issues
  row.notes = notes
  row.isValid = false
  return row
}

function classifyAndValidate(lineNumber, norm, currentYear) {
  const code = norm.compact

  // Exact or near-CIN candidates (18-24 chars starting with letter and containing digits/letters)
  const isCinCandidate =
    code.length === 21 ||
    (code.length >= 18 &&
      code.length <= 24 &&
      /^[A-Z0-9]+$/.test(code) &&
      /[0-9]{4}/.test(code))

  if (isCinCandidate) {
    return parseCin(lineNumber, norm, currentYear)
  }

  // Exact or near-LLPIN candidates
  const isLlpinCandidate =
    /^[A-Z]{3}-?[0-9]{4}$/.test(code) ||
    /^[A-Z0-9]{2,5}[-_/]{1,2}[A-Z0-9]{3,5}$/.test(code) ||
    (code.length >= 6 && code.length <= 8 && /^[A-Z]{2,4}[0-9]{3,5}$/.test(code))

  if (isLlpinCandidate) {
    // Watch out for FCRN/FLLPIN (F + 4-5 digits) before treating as malformed LLPIN.
    if (FCRN_RE.test(code)) {
      const row = buildEmptyRow(lineNumber, norm)
      row.issues = [
        'Looks like a Foreign Company/LLP Registration Number (FCRN/FLLPIN), not a CIN or LLPIN.',
      ]
      return row
    }
    return parseLlpin(lineNumber, norm)
  }

  // Helpful hints for other common Indian identifiers pasted accidentally.
  const row = buildEmptyRow(lineNumber, norm)
  if (FCRN_RE.test(code)) {
    row.issues = [
      'Looks like a Foreign Company/LLP Registration Number (FCRN/FLLPIN), not a CIN or LLPIN.',
    ]
  } else if (PAN_RE.test(code)) {
    row.issues = ['Looks like a PAN (10 characters), not a CIN or LLPIN.']
  } else if (GSTIN_RE.test(code)) {
    row.issues = ['Looks like a GSTIN (15 characters), not a CIN or LLPIN.']
  } else if (DIN_RE.test(code)) {
    row.issues = [
      'Looks like a Director Identification Number (DIN), not a CIN or LLPIN.',
    ]
  } else {
    row.issues = [
      `Unrecognized format (${code.length} character${code.length === 1 ? '' : 's'}). Expected a 21-character CIN or an 8-character LLPIN (e.g., AAA-1234).`,
    ]
    if (norm.hasNonAscii) {
      const pos = findNonAsciiPositions(code).slice(0, 5)
      row.issues.push(
        `Contains non-English/unusual character(s) at position ${pos.join(', ')}.`,
      )
    }
  }

  return row
}

export function checkBatch(rawText) {
  const currentYear = new Date().getFullYear()
  const byteLength = new TextEncoder().encode(rawText).length

  if (byteLength > MAX_INPUT_BYTES) {
    return {
      results: [],
      summary: { total: 0, valid: 0, invalid: 0, blankLines: 0 },
      meta: {
        softLimitExceeded: true,
        hardLimitExceeded: false,
        byteLimitExceeded: true,
      },
    }
  }

  const lines = rawText.split(/\r\n|\r|\n/)
  const hardLimitExceeded = lines.length > HARD_LINE_LIMIT
  const linesToProcess = hardLimitExceeded
    ? lines.slice(0, HARD_LINE_LIMIT)
    : lines

  const results = []
  const seen = new Map()
  let blankLines = 0
  let valid = 0
  let invalid = 0

  for (let i = 0; i < linesToProcess.length; i += 1) {
    const norm = normalizeLine(linesToProcess[i])
    if (norm.isEmpty) {
      blankLines += 1
      continue
    }

    const lineNumber = i + 1
    const row = classifyAndValidate(lineNumber, norm, currentYear)

    if (row.canonical) {
      if (seen.has(row.canonical)) {
        row.notes.push(`Duplicate of line ${seen.get(row.canonical)}.`)
      } else {
        seen.set(row.canonical, lineNumber)
      }
    }

    if (row.isValid) valid += 1
    else invalid += 1

    results.push(row)
  }

  return {
    results,
    summary: {
      total: results.length,
      valid,
      invalid,
      blankLines,
    },
    meta: {
      softLimitExceeded: lines.length > SOFT_LINE_LIMIT,
      hardLimitExceeded,
      byteLimitExceeded: false,
      totalLinesInput: lines.length,
    },
  }
}

function escapeCsvCell(value) {
  const str = String(value ?? '')
  // Guard against CSV formula injection in Excel / Google Sheets.
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`
  }
  return safe
}

export function buildResultsCsv(rows) {
  const headers = [
    'Line',
    'Input',
    'Normalized',
    'Status',
    'Entity',
    'Listed',
    'State',
    'Year',
    'Company Type',
    'Issues',
    'Notes',
  ]
  const lines = [headers.join(',')]
  for (const row of rows) {
    lines.push(
      [
        row.lineNumber,
        row.fullInput,
        row.canonical,
        row.isValid ? 'Valid' : 'Invalid',
        row.entityType,
        row.listing,
        row.state,
        row.year,
        row.companyType,
        row.issues.join(' | '),
        row.notes.join(' | '),
      ]
        .map(escapeCsvCell)
        .join(','),
    )
  }
  return lines.join('\r\n')
}
