"use client";

import { type ButtonHTMLAttributes, type Ref, useEffect, useState } from "react";
import { CosignLoader } from "./CosignLoader";
import motion from "./motion.module.css";
import styles from "./Button.module.css";

export const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

/** Reserves a control's final geometry without claiming that an action is available. */
export function ButtonPlaceholder({ children, size = "sm", className = "" }: {
  children: React.ReactNode;
  size?: ButtonSize;
  className?: string;
}) {
  return <span aria-hidden="true" inert data-pending-control className={buttonClassName("secondary", size, `pointer-events-none ${className}`)}>
    <span className="invisible">{children}</span>
  </span>;
}

const appearance = {
  newsStory: styles.newsStory,
  carouselIndicator: styles.carouselIndicator,
  editableText: styles.editableText,
  accountMenu: styles.accountMenu,
  previewDanger: "border-0 bg-transparent text-danger font-normal no-underline hover:underline underline-offset-4",
  previewAction: "border-0 bg-transparent text-muted font-normal no-underline hover:text-foreground hover:underline underline-offset-4",
  suggestion: styles.suggestion,
  feedControl: styles.feedControl,
  feedConnect: styles.feedConnect,
  awardsVote: styles.awardsVote,
  awardsSelected: styles.awardsSelected,
  awardsVoted: styles.awardsVoted,
  awardsTitle: styles.awardsTitle,
  awardsPickerTile: styles.awardsPickerTile,
  awardsSubmitted: styles.awardsSubmitted,
  /** Event RSVP bubbles follow the requested Partiful treatment. */
  eventRsvp: styles.eventRsvp,
  extensionLauncher:
    "border-line-strong bg-background text-foreground hover:bg-surface",
  accent: "border-accent bg-accent text-background hover:bg-accent-hover",
  /** Saturated accent on a fixed dark canvas, as in the Awards ballot. */
  accentOnDark: "border-accent bg-accent text-foreground hover:bg-accent-hover",
  surfaceOutline:
    "border-line bg-surface text-muted-strong hover:border-line-strong hover:text-foreground",
  primary:
    "border-foreground bg-foreground text-background hover:bg-muted-strong",
  inverseCircle:
    "rounded-full border-foreground bg-foreground text-background hover:bg-muted-strong",
  secondary:
    "border-line-strong bg-background text-foreground hover:bg-surface",
  /** A completed private interest signal keeps its visible confirmation. */
  signalSent:
    "border-accent-line bg-accent-subtle text-accent-hover disabled:!opacity-100",
  secondaryMuted:
    "border-line-strong bg-background text-muted-strong hover:bg-surface hover:text-foreground",
  outline:
    "border-line-strong bg-transparent text-foreground hover:bg-surface",
  toggleActive:
    "border-line-strong bg-background text-foreground shadow-sm hover:bg-background",
  toggleInactive:
    "border-line bg-surface text-muted-strong hover:border-line-strong hover:text-foreground",
  segmentedActive:
    "border-line-strong bg-background text-foreground shadow-sm hover:bg-background",
  segmentedInactive:
    "border-transparent bg-transparent text-muted-strong hover:bg-background hover:text-foreground",
  calendarDay: "border-transparent bg-surface-subtle text-foreground hover:border-line aria-pressed:border-line-strong",
  danger: "border-danger bg-danger text-background hover:opacity-90",
  dangerOutline:
    "border-line-strong bg-background text-danger hover:border-danger hover:bg-danger-subtle",
  success: "border-success bg-success text-background hover:opacity-90",
  admin: "!border-admin !bg-admin !text-admin-foreground hover:!bg-admin-hover",
  quiet:
    "border-transparent bg-transparent text-foreground underline decoration-line-strong underline-offset-4 hover:decoration-foreground",
  quietPlain: "border-transparent bg-transparent text-foreground no-underline",
  quietHoverUnderline:
    "border-transparent bg-transparent text-foreground no-underline underline-offset-2 hover:underline",
  /** Graph nodes keep their visual identity inside a larger pointer target. */
  graphNode: "border-0 bg-transparent text-muted-strong no-underline",
  graphNameTag: "border-line bg-background text-foreground no-underline shadow-sm",
  graphControl: "border-transparent bg-transparent text-muted-strong no-underline hover:bg-surface",
  navigationActive: "border-transparent bg-transparent !font-bold text-foreground no-underline",
  navigationIcon: "border-transparent bg-transparent text-foreground no-underline aria-expanded:bg-surface",
  quietMuted:
    "border-transparent bg-transparent text-muted no-underline hover:text-foreground",
  quietMutedStrong:
    "border-transparent bg-transparent text-muted-strong no-underline hover:text-foreground",
  quietMutedStrongUnderline:
    "border-transparent bg-transparent text-muted-strong no-underline hover:text-foreground hover:underline",
  quietMutedSurface:
    "border-transparent bg-transparent text-muted no-underline hover:bg-surface hover:text-foreground",
  quietDanger:
    "border-transparent bg-transparent text-danger no-underline hover:text-danger",
  quietAccent: "border-transparent bg-transparent text-accent no-underline",
  inlineExpand:
    "border-transparent bg-background text-accent no-underline",
  quietMutedDanger:
    "border-transparent bg-transparent text-muted no-underline hover:text-danger",
  /** A list header's heart: the header's icon buttons, red once liked. */
  headerLikeActive:
    "border-transparent bg-transparent text-danger no-underline hover:bg-surface",
  headerLikeInactive:
    "border-transparent bg-transparent text-muted no-underline hover:bg-surface hover:text-danger",
  reactionDangerActive:
    "gap-1.5 border-0 bg-transparent text-danger no-underline",
  reactionDangerInactive:
    "gap-1.5 border-0 bg-transparent text-muted no-underline hover:text-danger",
  reactionAccent:
    "gap-1.5 border-0 bg-transparent text-muted no-underline hover:text-accent",
  reactionAccentActive:
    "gap-1.5 border-0 bg-transparent text-accent no-underline",
  adminTriggerVisible:
    "pointer-events-auto relative z-10 border-0 bg-transparent text-muted-strong opacity-100 no-underline",
  adminTriggerHidden:
    "pointer-events-auto relative z-10 border-0 bg-transparent text-muted-strong opacity-0 no-underline group-hover:opacity-100 focus-visible:opacity-100",
  adminMenuItem:
    "border-0 bg-transparent text-muted no-underline hover:bg-surface hover:text-foreground",
  menuItemDanger:
    "border-0 bg-transparent text-danger no-underline hover:bg-surface hover:text-danger",
  /** The chosen row of a menu that picks one value, such as a sort order. */
  menuItemSelected: "border-0 bg-surface text-foreground no-underline",
  notificationOpen:
    "border-0 bg-transparent text-foreground no-underline hover:bg-surface",
  notificationClosed:
    "border-0 bg-transparent text-muted no-underline hover:bg-surface hover:text-foreground",
  filterActive:
    "border-foreground bg-foreground text-background no-underline hover:bg-foreground",
  feedbackActive:
    "border-0 bg-foreground text-background no-underline hover:bg-foreground",
  feedbackInactive:
    "border-0 bg-background text-foreground no-underline hover:bg-surface",
  animatedTabActive:
    "relative isolate border-transparent bg-transparent text-background no-underline",
  animatedTabInactive:
    "relative isolate border-transparent bg-transparent text-muted-strong no-underline hover:text-foreground",
  filterInactive:
    "border-line-strong bg-transparent text-muted no-underline hover:bg-surface hover:text-foreground",
  collectionTabActive:
    "border-x-0 border-t-0 border-b-2 border-accent bg-transparent text-foreground no-underline normal-case",
  collectionTabInactive:
    "border-x-0 border-t-0 border-b-2 border-transparent bg-transparent text-muted-strong no-underline normal-case hover:text-foreground",
  tabActive:
    "border-x-0 border-t-0 border-b border-foreground bg-transparent text-foreground no-underline",
  tabInactive:
    "border-x-0 border-t-0 border-b border-transparent bg-transparent text-muted no-underline hover:text-foreground",
  selectedRow: "border-0 bg-accent-subtle text-foreground no-underline",
  /** A row on a coloured band that owns its own background and states. */
  featuredRow: "border-0 bg-transparent text-foreground no-underline",
  row: "border-0 bg-background text-foreground no-underline hover:bg-surface-subtle",
  workspaceItem:
    "border-0 bg-background text-muted-strong no-underline hover:bg-surface aria-pressed:bg-surface aria-pressed:text-foreground",
  composerTool: "border-transparent bg-transparent text-muted no-underline",
  composerToolActive:
    "border-transparent bg-accent-subtle text-accent no-underline",
  overlay:
    "border-transparent bg-foreground/20 text-transparent no-underline hover:bg-foreground/20",
  sidebarHandle:
    "border-line-strong bg-background text-foreground no-underline shadow-md hover:bg-surface",
  listItem:
    "border-x-0 border-t-0 border-b border-line bg-transparent text-foreground no-underline hover:bg-surface",
  listItemLast:
    "rounded-none border-x-0 border-t-0 border-b border-line bg-transparent text-foreground no-underline last:border-b-0 hover:bg-surface",
  underlined:
    "border-transparent bg-transparent text-foreground underline decoration-line-strong underline-offset-2 hover:decoration-foreground",
  cardCorner:
    "border-transparent bg-current/30 text-inherit no-underline drop-shadow-[-1px_1px_0_var(--line-strong)] after:absolute after:top-[0.32rem] after:right-[0.38rem] after:font-serif after:text-xs after:leading-none after:italic after:text-background after:content-['i'] hover:bg-current/40",
  cardFlip:
    "rounded-full border-transparent bg-transparent text-muted no-underline hover:bg-surface hover:text-foreground",
  cardFlipProminent:
    "rounded-full border-foreground bg-foreground text-background no-underline shadow-sm hover:bg-foreground hover:opacity-85",
  disclosureRow:
    "border-x-0 border-t-0 border-b border-line bg-transparent text-muted-strong no-underline hover:border-foreground hover:text-foreground",
  /** A large either/or choice, such as how a new list is made. */
  choiceCardActive:
    "border-accent bg-accent-subtle text-foreground no-underline",
  choiceCardInactive:
    "border-line bg-background text-foreground no-underline hover:border-line-strong",
} as const;

const fieldIconSize =
  "h-[max(2.5rem,calc(1lh+1rem+2px))] min-h-10 w-[max(2.5rem,calc(1lh+1rem+2px))] shrink-0 p-0 type-body-small max-sm:text-base";

const sizes = {
  prose: styles.prose,
  newsStory: styles.newsStorySize,
  previewAction: "min-h-8 rounded-none px-0 py-1 text-xs",
  media: "block h-auto min-h-0 w-full rounded-none p-0",
  /** Full-width notification disclosure with room for its leading icon and summary. */
  notificationDisclosure: "h-auto min-h-0 w-full items-start justify-start gap-3 rounded-none px-4 py-5 text-left",
  suggestion: styles.suggestionSize,
  awardsHeader: styles.awardsHeader,
  awardsHero: styles.awardsHero,
  awardsTab: styles.awardsTab,
  awardsCopy: styles.awardsCopy,
  awardsVote: styles.awardsVoteSize,
  awardsSubmit: styles.awardsSubmit,
  eventRsvp: styles.eventRsvpSize,
  comfortableRounded: "min-h-11 rounded-lg px-5 text-sm",
  /** An action beside a message composer, set in the composer's own type. */
  composerActionRounded: "min-h-11 rounded-lg px-3 text-base font-normal sm:min-h-9 sm:text-sm",
  /** A compact display action, set at 18px beneath a 20px heading. */
  displayRounded: "min-h-0 rounded-lg px-4 py-1.5 text-lg font-normal",
  extensionLauncher:
    "fixed right-0 top-20 z-[2147483647] h-12 w-11 rounded-l-full border-r-0 p-0",
  xs: "min-h-0 px-0 py-1 text-xs",
  micro: "min-h-0 px-1 py-0 text-xs",
  inlineExpand: "min-h-0 py-0 pr-0 pl-2 text-xs",
  adminTrigger: "min-h-0 p-1",
  menuCompact: "min-h-0 w-full justify-start px-3 py-2 type-caption",
  filter: "min-h-0 px-3 py-2 text-xs",
  filterRounded: "min-h-0 rounded-lg px-3 py-2 text-xs",
  headerAction: "min-h-8 px-2 text-xs sm:min-h-9 sm:px-3",
  headerActionRounded: "min-h-8 rounded-lg px-2 text-xs sm:min-h-9 sm:px-3",
  /** A header icon button that also shows a count, such as a list's likes. */
  headerActionCount: "min-h-8 gap-1.5 px-2 text-xs sm:min-h-9 sm:px-2.5",
  headerActionIcon:
    "h-8 min-h-8 w-8 shrink-0 p-0 text-xs sm:h-9 sm:min-h-9 sm:w-9",
  notificationMobile: "min-h-14 w-full flex-1 flex-col gap-1 px-1 type-micro",
  notificationDesktop: "min-h-10 px-2 type-caption",
  clearAction: "h-10 min-h-10 px-2 text-xs",
  compact: "min-h-11 px-2.5 type-caption sm:min-h-8",
  compactRounded: "min-h-11 rounded-lg px-2.5 type-caption sm:min-h-8",
  compactIcon: "h-11 min-h-11 w-11 shrink-0 p-0 type-caption sm:h-8 sm:min-h-8 sm:w-8",
  inlineSentence: "min-h-11 px-1 type-caption sm:min-h-8",
  listInline: "h-6 min-h-6 px-2 text-xs",
  listInlineRounded: `h-6 min-h-6 rounded-lg px-2 text-xs ${styles.listCardAction}`,
  compactFirst: "min-h-8 px-2.5 type-caption first:border-r-0",
  segmentFirst: "min-h-9 rounded-none px-2 text-xs",
  segmentNext: "min-h-9 rounded-none border-l-0 px-2 text-xs",
  segmentedControl: "min-h-10 gap-2 rounded-sm px-3 type-caption",
  /** A segmented tab whose label may wrap onto a second line. */
  segmentedTab:
    "min-h-10 rounded-sm px-2 text-center leading-tight type-caption",
  tab: "min-h-10 rounded-none px-0 type-caption capitalize",
  sm: "min-h-11 px-3 type-caption sm:min-h-9",
  smRounded: "min-h-11 rounded-lg px-3 type-caption sm:min-h-9",
  /** Selectable contributor identity pills. */
  contributorPill: "min-h-11 rounded-full px-3 type-caption sm:min-h-9",
  navigation: "min-h-11 gap-1.5 px-0 text-sm sm:min-h-9",
  bottomNavigation: "min-h-16 px-1 text-xs",
  mobileNavigationIcon: "min-h-11 min-w-0 flex-1 rounded-none px-1",
  /** The lists rail's controls share one width so its right edge is a line. */
  rail: "min-h-11 w-[6.25rem] justify-center px-3 type-caption sm:min-h-9",
  md: "min-h-11 px-4 text-sm sm:min-h-10",
  /** Standard action dimensions with the Discover play button's corners. */
  mdRounded: "min-h-11 rounded-lg px-4 text-sm sm:min-h-10",
  mdRoundedFull: "min-h-11 w-full rounded-lg px-4 text-sm sm:min-h-10",
  mdFlush: "min-h-11 px-0 text-sm sm:min-h-10",
  /** Boxed input line-height + py-2 + borders, including the mobile 16px input font. */
  fieldIcon: fieldIconSize,
  fieldIconRounded: `${fieldIconSize} rounded-lg`,
  icon: "h-11 min-h-11 w-11 shrink-0 p-0 type-caption sm:h-10 sm:min-h-10 sm:w-10",
  iconRounded: "h-11 min-h-11 w-11 shrink-0 rounded-lg p-0 type-caption sm:h-10 sm:min-h-10 sm:w-10",
  iconRound:
    "h-11 min-h-11 w-11 shrink-0 rounded-full p-0 type-caption sm:h-10 sm:min-h-10 sm:w-10",
  iconRoundCompact: "h-8 min-h-8 w-8 shrink-0 rounded-full p-0 type-caption",
  overlay: "h-auto min-h-0 w-auto p-0",
  graphNode: "h-[50px] min-h-[50px] w-[50px] rounded-full p-0",
  graphExpandedNode: "min-h-0 flex-col gap-[inherit] border-0 p-0",
  graphListNode: "h-[50px] min-h-[50px] w-[50px] rounded-md p-0",
  graphNameTag: "h-8 min-h-8 w-full gap-2 rounded-full px-3 text-[13px]",
  graphZoom: "h-10 min-h-10 w-10 rounded-md p-0 text-lg sm:h-[34px] sm:min-h-[34px] sm:w-[34px]",
  graphReset: "min-h-10 min-w-[46px] rounded-md px-1 text-xs tabular-nums sm:min-h-[34px]",
  graphFilter: "min-h-10 rounded-md px-2 py-1.5 text-[13px] sm:min-h-8 sm:px-3",
  graphCardAction: "min-h-10 w-full min-w-0 gap-1 rounded-lg px-2 text-xs sm:min-h-8",
  graphCardIdentity: "min-h-12 min-w-0 flex-1 justify-start gap-3 p-0 text-left whitespace-normal",
  graphPlay: "min-h-10 gap-2 rounded-lg px-3 text-xs sm:min-h-9",
  graphGameCompact: "min-h-10 rounded-lg px-2 text-xs sm:min-h-8",
  checklist: "min-h-0 w-full justify-start gap-2 border-0 p-0 text-left type-body-small font-normal",
  sidebarHandle: "min-h-12 gap-2 px-4 text-sm",
  sidebarClose: "min-h-9 gap-2 px-3 type-caption",
  tinyIcon: "h-7 min-h-7 w-7 shrink-0 p-0 type-caption",
  reorderHandle: "h-8 min-h-8 w-3 touch-none shrink-0 cursor-grab rounded-none p-0 text-xs leading-none select-none active:cursor-grabbing",
  rankIcon: "h-6 min-h-6 w-6 shrink-0 p-0 type-caption",
  editIcon: "h-9 min-h-9 w-9 shrink-0 rounded-full p-0 text-sm",
  cornerFold:
    "h-11 min-h-11 w-11 shrink-0 p-0 [clip-path:polygon(100%_0,100%_100%,0_0)]",
  composerType:
    "min-h-7 w-full justify-start gap-1 border-transparent p-0 text-[0.8125rem]",
  composerOption: "min-h-9 w-full justify-start border-0 px-2 type-caption",
  composerListType: "h-7 min-h-7 gap-1.5 px-1.5 text-xs",
  composerChip:
    "h-7 min-h-7 max-w-40 gap-1.5 overflow-hidden px-1.5 text-[0.6875rem]",
  attachmentRemove: "h-5 min-h-5 w-5 min-w-5 p-0 type-caption",
  menu: "min-h-0 w-full justify-start gap-2 px-3 py-2 text-left text-sm",
  menuFlush: "min-h-0 w-full justify-start gap-2 px-0 py-2 text-left text-sm",
  result:
    "h-auto w-full justify-start gap-3 rounded-none px-3 py-2.5 text-left type-caption",
  choiceRow:
    "h-auto w-full justify-start gap-3 px-3 py-2 text-left type-caption",
  choiceBetween:
    "h-auto min-h-12 justify-between px-3 py-2 text-left type-caption",
  choiceRowSpacious:
    "h-auto w-full justify-between gap-4 rounded-none px-3 py-3 text-left text-sm",
  row: "h-auto w-full justify-start gap-3 rounded-none px-4 py-4 text-left text-sm",
  jobRow: "h-auto w-full justify-start gap-3 rounded-none px-4 pt-4 pb-3.5 text-left text-sm",
  workspaceItem:
    "min-h-12 w-full justify-start rounded-none px-4 py-3 text-left type-caption sm:px-6",
  directoryRow:
    "h-auto min-h-[4.5rem] w-full justify-start gap-3 rounded-none px-0 py-3 text-left text-sm lg:min-h-14 lg:py-2.5",
  directoryRowPadded:
    "h-auto min-h-[4.5rem] w-full justify-start gap-3 rounded-none px-4 py-3 text-left text-sm lg:min-h-14 lg:py-2.5",
  mobileBack:
    "h-auto min-h-14 w-full justify-start gap-3 rounded-none px-0 py-2 text-left text-sm",
  profileContents:
    "h-auto min-h-12 w-full justify-start gap-3 rounded-none px-0 py-1.5 text-left text-sm",
  disclosureRow:
    "min-h-11 w-full justify-between rounded-none px-0 type-caption sm:min-h-9",
  segment: "min-h-11 px-3 text-sm sm:min-h-10",
  calendarDay: "h-auto w-full flex-col items-start justify-start gap-0 rounded-lg p-3 text-left text-sm",
  choiceCardCompact:
    "relative h-auto min-h-11 w-full flex-col items-start justify-start gap-0 rounded-md p-3 text-left",
  choiceCard:
    "relative h-auto w-full flex-col items-start justify-start gap-0 rounded-md p-5 text-left",
} as const;

export type ButtonVariant = keyof typeof appearance;
export type ButtonSize = keyof typeof sizes;

/** Current shared appearances and sizes, used by the Storybook inventories. */
export const buttonVariants = Object.keys(appearance) as ButtonVariant[];
export const buttonSizes = Object.keys(sizes) as ButtonSize[];

/** Standalone actions share the tab switchers' 8px corners. Row and joined
 * control sizes retain their geometry; explicitly rounded shapes take priority. */
const roundedActionSizes = new Set<ButtonSize>([
  "xs", "micro", "adminTrigger", "filter", "headerAction",
  "headerActionCount", "headerActionIcon", "clearAction", "compact",
  "compactIcon", "inlineSentence", "listInline", "sm", "rail", "md",
  "mdFlush", "fieldIcon", "icon", "sidebarHandle", "sidebarClose",
  "tinyIcon", "rankIcon",
  "composerOption", "composerListType", "composerChip", "attachmentRemove",
  "segment",
]);

/** Long enough to be read as an answer, short enough not to be a state. */
const SETTLED_MS = 900;

/** Class string for something that must look like a button but is not one (a file-input label, a link). */
export function buttonClassName(
  variant: ButtonVariant = "primary",
  size: ButtonSize = "md",
  extra = "",
  isStatic = false,
) {
  const press = isStatic
    ? ""
    : "active:not-disabled:scale-[0.96] motion-reduce:transform-none";
  const radius = roundedActionSizes.has(size) && !appearance[variant].includes("rounded-")
    ? "rounded-lg"
    : "";
  return `${focusRing} ${radius} inline-flex cursor-pointer items-center justify-center border font-medium transition-[color,background-color,border-color,text-decoration-color,opacity,transform] duration-150 ease-out disabled:cursor-not-allowed disabled:opacity-50 ${press} ${appearance[variant]} ${sizes[size]} ${extra}`;
}

/** The same check the cosign button draws, arriving out of the ring. */
function SettledCheck() {
  return (
    <svg viewBox="0 0 24 24" className={motion.settledCheck}>
      <path
        d="m5 12.5 4.5 4.5L19 7.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="check-draw"
      />
    </svg>
  );
}

/**
 * The one button. Labels state the result ("Cosign", "Save profile").
 * `pending` swaps the label and disables the control by default so every
 * form shows the same in-flight state.
 *
 * The end of that state is worth as much as the start: when `pending` falls
 * without `failed`, the ring settles into a check for {@link SETTLED_MS} and
 * then the idle face comes back. Consumers only pass what they already pass;
 * the edge is tracked here so no caller has to hold a "just finished" flag.
 */
export function Button({
  variant = "primary",
  size = "md",
  pending = false,
  pendingIndicator = true,
  disableWhilePending = true,
  pendingLabel,
  settledLabel,
  successFeedback = true,
  failed = false,
  iconOnly = false,
  static: isStatic = false,
  className = "",
  children,
  type = "button",
  disabled,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  ref?: Ref<HTMLButtonElement>;
  variant?: ButtonVariant;
  size?: ButtonSize;
  pending?: boolean;
  /** Hide the extra loader when the control's own content conveys its state. */
  pendingIndicator?: boolean;
  /** Allow buffered controls, such as live search, to accept input while busy. */
  disableWhilePending?: boolean;
  pendingLabel?: string;
  /** Replaces `pendingLabel` once the round trip lands; defaults to "Done". */
  settledLabel?: string;
  /** Skip the success check when the control's own state confirms the action. */
  successFeedback?: boolean;
  /** A round trip that ended in an error has nothing to confirm. */
  failed?: boolean;
  /**
   * A button whose whole face is one icon: the ring stands in for it rather
   * than crowding in beside it, and the words go to the live region alone.
   */
  iconOnly?: boolean;
  /** Disable tactile press scaling where movement would distract. */
  static?: boolean;
}) {
  const [settled, setSettled] = useState(false);
  const [previousPending, setPreviousPending] = useState(pending);

  // The edge is read during render, not synchronised in an effect: the check
  // is a direct consequence of `pending` falling, and a second attempt
  // supersedes the answer to the first.
  if (previousPending !== pending) {
    setPreviousPending(pending);
    setSettled(previousPending && !pending && !failed && successFeedback);
  }

  useEffect(() => {
    if (!settled) return;
    const timer = setTimeout(() => setSettled(false), SETTLED_MS);
    return () => clearTimeout(timer);
  }, [settled]);

  const state = pending ? "pending" : settled ? "settled" : "idle";
  const statusText =
    state === "pending"
      ? (pendingLabel ?? "Working…")
      : state === "settled"
        ? (settledLabel ?? "Done")
        : "";
  // A button that gave the state its own words keeps showing them in place of
  // its label; every other button keeps its own face and takes the ring beside
  // it, so nothing on the page changes width more than the ring is wide.
  const showsStatusText = state !== "idle" && pendingLabel !== undefined;
  const showsChildren =
    state === "idle" || (pendingLabel === undefined && (!iconOnly || (pending && !pendingIndicator)));

  return (
    <button
      type={type}
      disabled={disabled || (pending && disableWhilePending)}
      aria-busy={pending || undefined}
      data-state={state === "idle" ? undefined : state}
      className={buttonClassName(variant, size, className, isStatic)}
      {...props}
    >
      {state !== "idle" && (state !== "pending" || pendingIndicator) && (
        <span
          aria-hidden
          className={`${motion.stateIcon} ${
            showsChildren || showsStatusText ? motion.stateIconLeading : ""
          }`}
        >
          {state === "pending" ? (
            <CosignLoader size={14} />
          ) : (
            <>
              <span className={motion.loaderSettling}><CosignLoader size={14} /></span>
              <SettledCheck />
            </>
          )}
        </span>
      )}
      {showsChildren && children}
      {/*
        The ring and the check are the visual half; the sentence is what gets
        announced, kept even where the button only shows the icon.
      */}
      {state !== "idle" && (
        <span
          aria-live="polite"
          className={showsStatusText ? undefined : "sr-only"}
        >
          {statusText}
        </span>
      )}
    </button>
  );
}
