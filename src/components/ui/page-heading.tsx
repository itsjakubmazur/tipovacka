/** Page title, set like the top line of a fight poster, with its facts (which
 * season, how many of us, where) in plain text underneath. */
export function PageHeading({
  facts,
  children,
  className,
}: {
  facts?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <h1 className="display-type text-balance text-6xl leading-[1.05] lg:text-8xl">{children}</h1>
      {facts && <p className="mt-2 text-neutral-600 dark:text-neutral-400">{facts}</p>}
    </div>
  );
}
