import { logoShapes, palette, wordmark } from "@alcove/core";

/** The mark and name side by side. The name takes the colour of the text around it. */
export function Logo() {
  return (
    <span className="logo" role="img" aria-label="Alcove+">
      <svg className="logo-mark" viewBox="24 22 280 283" aria-hidden="true">
        {logoShapes.map(({ colour, d }) => <path key={d} fill={palette[colour]} d={d} />)}
      </svg>
      <svg className="logo-word" viewBox="0 0 508 103" aria-hidden="true">
        <path fill="currentColor" d={wordmark.letters} />
        <path fill={palette.brass} d={wordmark.plus} />
      </svg>
    </span>
  );
}
