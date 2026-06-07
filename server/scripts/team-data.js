// The 48 qualified nations for FIFA World Cup 2026, in their actual groups
// (sourced from the official draw via openfootball). Codes are FIFA 3-letter;
// `iso` is the 2-letter code used for flag images.
const FLAG = (cc) => String.fromCodePoint(...cc.toUpperCase().split('').map(c => 127397 + c.charCodeAt(0)));

const TEAMS = [
  // Group A
  { code: 'MEX', name: 'Mexico',               iso: 'MX', group: 'A' },
  { code: 'RSA', name: 'South Africa',         iso: 'ZA', group: 'A' },
  { code: 'KOR', name: 'South Korea',          iso: 'KR', group: 'A' },
  { code: 'CZE', name: 'Czech Republic',       iso: 'CZ', group: 'A' },
  // Group B
  { code: 'CAN', name: 'Canada',               iso: 'CA', group: 'B' },
  { code: 'BIH', name: 'Bosnia & Herzegovina', iso: 'BA', group: 'B' },
  { code: 'QAT', name: 'Qatar',                iso: 'QA', group: 'B' },
  { code: 'SUI', name: 'Switzerland',          iso: 'CH', group: 'B' },
  // Group C
  { code: 'BRA', name: 'Brazil',               iso: 'BR', group: 'C' },
  { code: 'MAR', name: 'Morocco',              iso: 'MA', group: 'C' },
  { code: 'HAI', name: 'Haiti',                iso: 'HT', group: 'C' },
  { code: 'SCO', name: 'Scotland',             iso: 'GB', group: 'C' },
  // Group D
  { code: 'USA', name: 'USA',                  iso: 'US', group: 'D' },
  { code: 'PAR', name: 'Paraguay',             iso: 'PY', group: 'D' },
  { code: 'AUS', name: 'Australia',            iso: 'AU', group: 'D' },
  { code: 'TUR', name: 'Turkey',               iso: 'TR', group: 'D' },
  // Group E
  { code: 'GER', name: 'Germany',              iso: 'DE', group: 'E' },
  { code: 'CUW', name: 'Curaçao',              iso: 'CW', group: 'E' },
  { code: 'CIV', name: 'Ivory Coast',          iso: 'CI', group: 'E' },
  { code: 'ECU', name: 'Ecuador',              iso: 'EC', group: 'E' },
  // Group F
  { code: 'NED', name: 'Netherlands',          iso: 'NL', group: 'F' },
  { code: 'JPN', name: 'Japan',                iso: 'JP', group: 'F' },
  { code: 'SWE', name: 'Sweden',               iso: 'SE', group: 'F' },
  { code: 'TUN', name: 'Tunisia',              iso: 'TN', group: 'F' },
  // Group G
  { code: 'BEL', name: 'Belgium',              iso: 'BE', group: 'G' },
  { code: 'EGY', name: 'Egypt',                iso: 'EG', group: 'G' },
  { code: 'IRN', name: 'Iran',                 iso: 'IR', group: 'G' },
  { code: 'NZL', name: 'New Zealand',          iso: 'NZ', group: 'G' },
  // Group H
  { code: 'ESP', name: 'Spain',                iso: 'ES', group: 'H' },
  { code: 'CPV', name: 'Cape Verde',           iso: 'CV', group: 'H' },
  { code: 'KSA', name: 'Saudi Arabia',         iso: 'SA', group: 'H' },
  { code: 'URU', name: 'Uruguay',              iso: 'UY', group: 'H' },
  // Group I
  { code: 'FRA', name: 'France',               iso: 'FR', group: 'I' },
  { code: 'SEN', name: 'Senegal',              iso: 'SN', group: 'I' },
  { code: 'IRQ', name: 'Iraq',                 iso: 'IQ', group: 'I' },
  { code: 'NOR', name: 'Norway',               iso: 'NO', group: 'I' },
  // Group J
  { code: 'ARG', name: 'Argentina',            iso: 'AR', group: 'J' },
  { code: 'DZA', name: 'Algeria',              iso: 'DZ', group: 'J' },
  { code: 'AUT', name: 'Austria',              iso: 'AT', group: 'J' },
  { code: 'JOR', name: 'Jordan',               iso: 'JO', group: 'J' },
  // Group K
  { code: 'POR', name: 'Portugal',             iso: 'PT', group: 'K' },
  { code: 'COD', name: 'DR Congo',             iso: 'CD', group: 'K' },
  { code: 'UZB', name: 'Uzbekistan',           iso: 'UZ', group: 'K' },
  { code: 'COL', name: 'Colombia',             iso: 'CO', group: 'K' },
  // Group L
  { code: 'ENG', name: 'England',              iso: 'GB', group: 'L' },
  { code: 'CRO', name: 'Croatia',              iso: 'HR', group: 'L' },
  { code: 'GHA', name: 'Ghana',                iso: 'GH', group: 'L' },
  { code: 'PAN', name: 'Panama',               iso: 'PA', group: 'L' },
];

module.exports = TEAMS.map(t => ({ ...t, flag: FLAG(t.iso) }));
