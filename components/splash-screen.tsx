export function SplashScreen() {
  return (
    <div className="radar-splash" role="status" aria-label="Радар загружается">
      <div className="radar-splash__brand">
        <h1>РАДАР</h1>
        <p>Найди мероприятия, компанию и друзей</p>
      </div>
      <svg className="radar-splash__graphic" viewBox="0 0 402 874" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs>
          <radialGradient id="beamPink" cx="181" cy="681" r="920" gradientUnits="userSpaceOnUse">
            <stop stopColor="var(--color-splash-pink)" stopOpacity="0"/><stop offset=".16" stopColor="var(--color-splash-pink)" stopOpacity=".08"/><stop offset=".45" stopColor="var(--color-splash-pink)" stopOpacity=".42"/><stop offset=".82" stopColor="var(--color-splash-pink)" stopOpacity=".8"/><stop offset="1" stopColor="var(--color-splash-pink)" stopOpacity=".24"/>
          </radialGradient>
          <radialGradient id="beamLime" cx="181" cy="681" r="920" gradientUnits="userSpaceOnUse">
            <stop stopColor="var(--color-splash-lime)" stopOpacity="0"/><stop offset=".16" stopColor="var(--color-splash-lime)" stopOpacity=".08"/><stop offset=".45" stopColor="var(--color-splash-lime)" stopOpacity=".46"/><stop offset=".82" stopColor="var(--color-splash-lime)" stopOpacity=".88"/><stop offset="1" stopColor="var(--color-splash-lime)" stopOpacity=".26"/>
          </radialGradient>
          <radialGradient id="ambient" cx="181" cy="681" r="920" gradientUnits="userSpaceOnUse">
            <stop stopColor="var(--color-splash-ambient)"/><stop offset="1" stopColor="var(--color-splash-background)"/>
          </radialGradient>
        </defs>
        <rect width="402" height="874" fill="url(#ambient)"/>
        <g className="radar-splash__beams" style={{ transformOrigin: "181px 681px" }}>
          <path className="radar-splash__beam" d="M181 681 -1268 293 A1500 1500 0 0 1 -207 -768Z" fill="url(#beamPink)"/>
          <path className="radar-splash__beam-core" d="M181 681 -1268 293 A1500 1500 0 0 1 -207 -768Z" fill="url(#beamPink)"/>
          <path className="radar-splash__beam" d="M181 681 1630 1069 A1500 1500 0 0 1 569 2130Z" fill="url(#beamLime)"/>
          <path className="radar-splash__beam-core" d="M181 681 1630 1069 A1500 1500 0 0 1 569 2130Z" fill="url(#beamLime)"/>
        </g>
        <g className="radar-splash__rings" fill="none" stroke="var(--color-splash-ring)" strokeWidth="1">
          <circle cx="181" cy="681" r="140"/>
          <circle cx="181" cy="681" r="280"/>
          <circle cx="181" cy="681" r="420"/>
          <circle cx="181" cy="681" r="560"/>
        </g>
      </svg>
    </div>
  );
}
