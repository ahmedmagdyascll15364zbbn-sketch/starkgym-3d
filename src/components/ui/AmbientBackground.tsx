/**
 * Subtle layered atmospheric backdrop adding warm obsidian-crimson spatial depth
 * and delicate tactile grain behind all StarkGym surfaces.
 */
export function AmbientBackground() {
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      {/* Primary warm crimson top aurora */}
      <div className="stark-orb-one absolute -top-40 right-[12%] h-[420px] w-[520px] rounded-full bg-[radial-gradient(circle,rgba(229,57,53,0.16),transparent_68%)] blur-3xl" />
      {/* Secondary burnt-orange depth orb */}
      <div className="stark-orb-two absolute top-[26%] -left-32 h-[380px] w-[420px] rounded-full bg-[radial-gradient(circle,rgba(249,115,22,0.11),transparent_70%)] blur-3xl" />
      {/* Deep warm bottom glow */}
      <div className="absolute -bottom-48 left-1/3 h-[420px] w-[620px] rounded-full bg-[radial-gradient(circle,rgba(185,28,28,0.1),transparent_72%)] blur-3xl" />
      {/* Subtle tactile film grain overlay */}
      <div
        className="absolute inset-0 opacity-[0.032]"
        style={{
          backgroundImage:
            "url(\"data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")",
        }}
      />
    </div>
  )
}
