const HEX = '0123456789abcdef';

// Call/peer IDs only need to be unique per LAN session; room IDs (the join secret) come from SecureRandom natively.
export function createId(length = 16): string {
  let id = '';
  for (let i = 0; i < length; i++) {
    id += HEX[Math.floor(Math.random() * HEX.length)];
  }
  return id;
}
