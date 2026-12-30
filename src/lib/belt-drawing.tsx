import { CHAMPION, MARK, MARK_SMALL, OCTAGON } from "@/lib/logo";

export const BELT_WIDTH = 400;
export const BELT_HEIGHT = 172;

/** The garage belt, as the contents of a 400×172 svg: a leather strap, the
 * mark cast in gold in the middle and on a plate either side, and a ribbon.
 *
 * A plain function returning plain svg elements, no hooks and no text, because
 * the generated pictures draw it too and their renderer supports neither.
 * `id` keeps the gradients of two belts on one page apart. */
export function beltDrawing(id: string) {
  const gold = `url(#gold${id})`;
  const rim = `url(#rim${id})`;
  const plate = (cx: number, cy: number, r: number) =>
    `translate(${cx - r} ${cy - r}) scale(${r / 50})`;
  return [
    <defs key="defs">
      <linearGradient id={`gold${id}`} x1="0" y1="0" x2="0.35" y2="1">
        <stop offset="0" stopColor="#fff3b0" />
        <stop offset="0.35" stopColor="#ffd400" />
        <stop offset="0.7" stopColor="#c99a00" />
        <stop offset="1" stopColor="#8a6500" />
      </linearGradient>
      <linearGradient id={`rim${id}`} x1="0" y1="1" x2="0.35" y2="0">
        <stop offset="0" stopColor="#ffe680" />
        <stop offset="0.5" stopColor="#a87d00" />
        <stop offset="1" stopColor="#fff3b0" />
      </linearGradient>
      <linearGradient id={`strap${id}`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#3a3430" />
        <stop offset="0.5" stopColor="#1d1916" />
        <stop offset="1" stopColor="#0e0c0a" />
      </linearGradient>
    </defs>,
    <path key="strap" d="M2 56Q200 26 398 56V108Q200 138 2 108Z" fill={`url(#strap${id})`} />,
    <path
      key="stitch"
      d="M7 62Q200 33 393 62M7 102Q200 131 393 102"
      fill="none"
      stroke="#a87d00"
      strokeWidth="1.2"
      strokeDasharray="4 4"
      opacity="0.7"
    />,
    <path key="stud-l" d={OCTAGON} transform={plate(33, 82, 18)} fill={gold} stroke={rim} strokeWidth="7" />,
    <path key="stud-r" d={OCTAGON} transform={plate(367, 82, 18)} fill={gold} stroke={rim} strokeWidth="7" />,
    <path key="back-l" d={OCTAGON} transform={plate(87, 81, 30)} fill="#17130f" />,
    <path key="back-r" d={OCTAGON} transform={plate(313, 81, 30)} fill="#17130f" />,
    <path key="side-l" d={MARK_SMALL} transform={plate(87, 81, 30)} fill={gold} />,
    <path key="side-r" d={MARK_SMALL} transform={plate(313, 81, 30)} fill={gold} />,
    <path key="back" d={OCTAGON} transform={plate(200, 78, 77)} fill="#17130f" stroke={rim} strokeWidth="2" />,
    <path key="mark" d={MARK} transform={plate(200, 78, 75)} fill={gold} />,
    <path key="ribbon" d="M120 136H280L291 170H109Z" fill={gold} stroke="#0e0c0a" strokeWidth="3" />,
    <path
      key="champion"
      d={CHAMPION.path}
      transform={`translate(${200 - (CHAMPION.width * 0.235) / 2} 162) scale(0.235)`}
      fill="#17130f"
    />,
  ];
}
