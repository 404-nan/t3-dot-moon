import type { SVGProps } from "react";

// Takes the place of T3 Code's own file, so it keeps that name. The drawing is Dot Moon's.
export function T3Wordmark(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...props} viewBox="3.7 1 19.3 22" xmlns="http://www.w3.org/2000/svg">
      <path d="M4.39 4.06A11 11 0 1 1 12.35 23A11 11 0 0 0 4.39 4.06Z" fill="currentColor" />
    </svg>
  );
}
