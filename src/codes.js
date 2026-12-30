export const LISTING_STATUS = {
  L: 'Listed',
  U: 'Unlisted',
}

// status: 'confirmed' | 'new' | 'legacy' | 'uncertain'
export const STATE_CODES = {
  AN: { name: 'Andaman & Nicobar Islands', status: 'confirmed' },
  AP: { name: 'Andhra Pradesh', status: 'confirmed' },
  AD: {
    name: 'Andhra Pradesh',
    status: 'uncertain',
    note: 'Unsure code (AD appears in some TIN lists); standard MCA code is AP — cross-check on MCA.',
  },
  AR: { name: 'Arunachal Pradesh', status: 'confirmed' },
  AS: { name: 'Assam', status: 'confirmed' },
  BR: { name: 'Bihar', status: 'confirmed' },
  BH: {
    name: 'Bihar',
    status: 'uncertain',
    note: 'Unsure code (BH appears in some older lists); standard MCA code is BR — cross-check on MCA.',
  },
  CH: { name: 'Chandigarh', status: 'confirmed' },
  CT: { name: 'Chhattisgarh', status: 'confirmed' },
  CG: {
    name: 'Chhattisgarh',
    status: 'uncertain',
    note: 'Unsure code (CG is a common state code, while MCA normally uses CT) — cross-check on MCA.',
  },
  DC: {
    name: 'Delhi (RoC Delhi-II)',
    status: 'new',
    introducedYear: 2026,
    note: 'New RoC jurisdiction code introduced Feb 2026.',
  },
  DD: {
    name: 'Daman & Diu',
    status: 'legacy',
    note: 'Legacy pre-2020 UT code (merged with Dadra & Nagar Haveli).',
  },
  DN: {
    name: 'Dadra & Nagar Haveli',
    status: 'legacy',
    note: 'Pre-2020 UT code (merged with Daman & Diu).',
  },
  DL: { name: 'Delhi', status: 'confirmed' },
  GA: { name: 'Goa', status: 'confirmed' },
  GJ: { name: 'Gujarat', status: 'confirmed' },
  HP: { name: 'Himachal Pradesh', status: 'confirmed' },
  HR: { name: 'Haryana', status: 'confirmed' },
  JH: { name: 'Jharkhand', status: 'confirmed' },
  JK: { name: 'Jammu & Kashmir', status: 'confirmed' },
  KA: { name: 'Karnataka', status: 'confirmed' },
  KL: { name: 'Kerala', status: 'confirmed' },
  LA: {
    name: 'Ladakh',
    status: 'uncertain',
    note: 'Unsure code (sources conflict between LH and LA for Ladakh) — cross-check on MCA.',
  },
  LH: {
    name: 'Ladakh',
    status: 'uncertain',
    note: 'Unsure code (reported for Ladakh; not yet confirmed in all lists) — cross-check on MCA.',
  },
  LD: {
    name: 'Lakshadweep',
    status: 'uncertain',
    note: 'Unsure usage (verify LD vs KL/RoC Ernakulam on MCA).',
  },
  MH: { name: 'Maharashtra', status: 'confirmed' },
  ME: {
    name: 'Maharashtra (RoC Nagpur)',
    status: 'new',
    introducedYear: 2026,
    note: 'New RoC Nagpur code introduced Feb 2026 (covers Vidarbha & Marathwada).',
  },
  MR: {
    name: 'Maharashtra (RoC Mumbai-II)',
    status: 'new',
    introducedYear: 2026,
    note: 'New RoC Mumbai-II (Navi Mumbai) code introduced Feb 2026.',
  },
  PN: { name: 'Maharashtra (RoC Pune)', status: 'confirmed' },
  ML: { name: 'Meghalaya', status: 'confirmed' },
  MN: { name: 'Manipur', status: 'confirmed' },
  MP: { name: 'Madhya Pradesh', status: 'confirmed' },
  MZ: { name: 'Mizoram', status: 'confirmed' },
  MI: {
    name: 'Mizoram',
    status: 'uncertain',
    note: 'Unsure code (MI appears in some TIN lists alongside MZ) — cross-check on MCA.',
  },
  NL: { name: 'Nagaland', status: 'confirmed' },
  OD: { name: 'Odisha', status: 'confirmed' },
  OR: {
    name: 'Odisha',
    status: 'legacy',
    note: 'Legacy code for Odisha (newer incorporations use OD).',
  },
  PB: { name: 'Punjab', status: 'confirmed' },
  PY: { name: 'Puducherry', status: 'confirmed' },
  RJ: { name: 'Rajasthan', status: 'confirmed' },
  SK: { name: 'Sikkim', status: 'confirmed' },
  TN: { name: 'Tamil Nadu', status: 'confirmed' },
  TZ: { name: 'Tamil Nadu (RoC Coimbatore)', status: 'confirmed' },
  TG: { name: 'Telangana', status: 'confirmed' },
  TS: { name: 'Telangana', status: 'confirmed' },
  TR: { name: 'Tripura', status: 'confirmed' },
  UP: { name: 'Uttar Pradesh', status: 'confirmed' },
  UW: {
    name: 'Uttar Pradesh (RoC UP-II, Noida)',
    status: 'new',
    introducedYear: 2026,
    note: 'New RoC Uttar Pradesh-II (Noida) code introduced Feb 2026.',
  },
  UT: { name: 'Uttarakhand', status: 'confirmed' },
  UR: {
    name: 'Uttarakhand',
    status: 'legacy',
    note: 'Legacy code for Uttarakhand (newer incorporations use UT).',
  },
  UK: {
    name: 'Uttarakhand',
    status: 'uncertain',
    note: 'Unsure code (UK is postal shorthand; MCA normally uses UT or UR) — cross-check on MCA.',
  },
  WB: { name: 'West Bengal', status: 'confirmed' },
  WR: {
    name: 'West Bengal (RoC Kolkata-II)',
    status: 'new',
    introducedYear: 2026,
    note: 'New RoC Kolkata-II code introduced Feb 2026.',
  },
}

// status: 'confirmed' | 'uncertain'
export const COMPANY_TYPES = {
  PTC: { name: 'Private Limited', status: 'confirmed' },
  PLC: { name: 'Public Limited', status: 'confirmed' },
  OPC: { name: 'One Person Company', status: 'confirmed' },
  GOI: { name: 'Government of India Company', status: 'confirmed' },
  SGC: { name: 'State Government Company', status: 'confirmed' },
  NPL: { name: 'Not-for-Profit (Section 8)', status: 'confirmed' },
  FTC: { name: 'Subsidiary of Foreign Company', status: 'confirmed' },
  ULL: { name: 'Public (Unlimited Liability)', status: 'confirmed' },
  ULT: { name: 'Private (Unlimited Liability)', status: 'confirmed' },
  GAP: { name: 'General Association (Public)', status: 'confirmed' },
  GAT: { name: 'General Association (Private)', status: 'confirmed' },
  FLC: {
    name: 'Financial Lease Company (Public)',
    status: 'uncertain',
    note: 'Unsure company type code (some sources confuse FLC with FTC) — cross-check on MCA.',
  },
  NLC: {
    name: 'NLC (Unverified Variant)',
    status: 'uncertain',
    note: 'Unsure company type code — not consistently listed in MCA specs; cross-check on MCA.',
  },
  NDI: {
    name: 'Nidhi Company (Unverified Code)',
    status: 'uncertain',
    note: 'Unsure company type code (most Nidhi companies use PLC) — cross-check on MCA.',
  },
  STC: {
    name: 'STC (Unverified Variant)',
    status: 'uncertain',
    note: 'Unsure company type code — cross-check on MCA.',
  },
  SGL: {
    name: 'SGL (Unverified Variant)',
    status: 'uncertain',
    note: 'Unsure company type code — cross-check on MCA.',
  },
  SGN: {
    name: 'SGN (Unverified Variant)',
    status: 'uncertain',
    note: 'Unsure company type code — cross-check on MCA.',
  },
  GLC: {
    name: 'GLC (Unverified Variant)',
    status: 'uncertain',
    note: 'Unsure company type code — cross-check on MCA.',
  },
  GOC: {
    name: 'GOC (Unverified Variant)',
    status: 'uncertain',
    note: 'Unsure company type code — cross-check on MCA.',
  },
}

export const TYPE_TYPO_HINTS = {
  PVT: 'PTC',
  PUB: 'PLC',
}
