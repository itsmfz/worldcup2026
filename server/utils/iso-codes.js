// Country name -> flag code (flagcdn). UK home nations use subdivision codes.
const ISO = {
  mexico: 'mx', 'south africa': 'za', 'south korea': 'kr', 'korea republic': 'kr',
  czechia: 'cz', 'czech republic': 'cz', canada: 'ca',
  'bosnia and herzegovina': 'ba', 'bosnia & herzegovina': 'ba', qatar: 'qa',
  switzerland: 'ch', brazil: 'br', morocco: 'ma', haiti: 'ht', scotland: 'gb-sct',
  usa: 'us', 'united states': 'us', paraguay: 'py', australia: 'au',
  turkey: 'tr', turkiye: 'tr', germany: 'de', curacao: 'cw',
  'ivory coast': 'ci', "cote d'ivoire": 'ci', ecuador: 'ec', netherlands: 'nl',
  japan: 'jp', sweden: 'se', tunisia: 'tn', belgium: 'be', egypt: 'eg',
  iran: 'ir', 'ir iran': 'ir', 'new zealand': 'nz', spain: 'es',
  'cape verde': 'cv', 'cabo verde': 'cv', 'saudi arabia': 'sa', uruguay: 'uy',
  france: 'fr', senegal: 'sn', iraq: 'iq', norway: 'no', argentina: 'ar',
  algeria: 'dz', austria: 'at', jordan: 'jo', portugal: 'pt',
  'dr congo': 'cd', 'congo dr': 'cd', 'democratic republic of congo': 'cd',
  uzbekistan: 'uz', colombia: 'co', england: 'gb-eng', croatia: 'hr',
  ghana: 'gh', panama: 'pa',
  // other potential qualifiers
  italy: 'it', nigeria: 'ng', cameroon: 'cm', serbia: 'rs', denmark: 'dk',
  poland: 'pl', chile: 'cl', peru: 'pe', 'costa rica': 'cr', wales: 'gb-wls',
  ukraine: 'ua', greece: 'gr', nicaragua: 'ni', honduras: 'hn',
};

function isoFor(name) {
  const n = (name || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
  return ISO[n] || null;
}

module.exports = { isoFor };
