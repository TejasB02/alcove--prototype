import { logoCrosses, logoShapes, palette, wordmark } from "@alcove/core";

/** Small marks leave out the crosses, which blur into specks. */
export function LogoMark({ small = false }: { small?: boolean }) {
  return (
    <svg className={small ? "logo-mark" : undefined} viewBox={small ? "24 22 280 283" : "0 0 328 328"} aria-hidden="true">
      {logoShapes.map(({ colour, d }) => <path key={d} fill={palette[colour]} d={d} />)}
      {!small && <path fill={palette.brass} d={logoCrosses} />}
    </svg>
  );
}

/** The mark and name side by side, for claret backgrounds. */
export function Logo() {
  return (
    <div className="logo" role="img" aria-label="Alcove+">
      <LogoMark small />
      <svg className="logo-word" viewBox="0 0 508 103" aria-hidden="true">
        <path fill={palette.ivory} d={wordmark.letters} />
        <path fill={palette.brass} d={wordmark.plus} />
      </svg>
    </div>
  );
}
