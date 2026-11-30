// Approximate map positions for the demo workspace's sample addresses (demo data only — real
// addresses are placed on the map by the address-lookup provider). They let route planning show
// realistic drive distances in the demo without any external service.
export const DEMO_COORDS: Record<string, [lat: number, lng: number]> = {
  "845 Ocean Dr": [25.779, -80.131],
  "2301 SW 8th St": [25.7655, -80.2337],
  "17 Grand Bay Dr": [25.6935, -80.1625],
  "6200 SW 72nd Ct": [25.7112, -80.3105],
  "1500 Bay Rd": [25.7878, -80.1418],
  "3400 Main Hwy": [25.7265, -80.243],
  "455 Grand Bay Dr": [25.697, -80.16],
  "1010 Brickell Ave": [25.7646, -80.1913],
  "7801 SW 57th Ave": [25.6967, -80.2846],
  "120 Mendoza Ave": [25.756, -80.262],
  "9 Island Ave": [25.7905, -80.145],
  "2750 SW 22nd Ave": [25.748, -80.2335],
  "300 S Pointe Dr": [25.7685, -80.1345],
};

export function demoCoords(street: string) {
  const c = DEMO_COORDS[street];
  return c ? { lat: c[0], lng: c[1] } : {};
}
