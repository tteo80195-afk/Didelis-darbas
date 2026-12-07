/** RAL Classic → sRGB hex (approximate, widely used reference values) for the colours the catalog uses most. */
export const RAL: Record<string, string> = {
  '1013': '#e3d9c6', '1015': '#e6d2b5', '3005': '#5e2028', '3009': '#6d342d', '3011': '#7e292c',
  '5010': '#13447c', '6005': '#0f4336', '6020': '#37422f', '7016': '#383e42', '7024': '#474a50',
  '7035': '#cbd0cc', '7040': '#9ca4a9', '7047': '#d0d0d0', '8003': '#7f4031', '8004': '#8f4e35',
  '8011': '#5a3a29', '8014': '#4a3526', '8017': '#44322d', '8019': '#3d3635', '8028': '#4e3b2b',
  '9001': '#e9e0d2', '9002': '#d7d5cb', '9003': '#ecece7', '9005': '#0e0e10', '9006': '#a1a1a0',
  '9007': '#878581', '9010': '#f1ece1', '9016': '#f1f0ea', '9017': '#1e1e1e', '9018': '#cfd3cd',
};

/** Resolve "RAL9016", "RAL 9016", "#aabbcc" or a bare RAL number to a hex colour. */
export function colorHex(code: string | undefined, fallback = '#cccccc'): string {
  if (!code) return fallback;
  if (/^#[0-9a-f]{6}$/i.test(code)) return code;
  const m = /^(?:RAL\s*)?(\d{4})$/i.exec(code.trim());
  return (m && RAL[m[1]!]) || fallback;
}

/** Fallback colours by wall layer role when the material has no PBR colour. */
export const ROLE_COLOR: Record<string, string> = {
  'finish-ext': '#e8e2d4', cladding: '#b48a5a', 'ventilation-gap': '#dddddd', 'wind-barrier': '#c9d6e3',
  insulation: '#f3e27a', structure: '#d4cfc4', 'vapor-barrier': '#8fb3d9', 'service-cavity': '#eeeeee',
  board: '#f1f1ef', 'finish-int': '#f6f3ee', screed: '#bdbab3', 'underfloor-heating': '#e5a1a1',
  'damp-proof': '#555555', base: '#a69f93', covering: '#8a8a8a', membrane: '#666666',
};
