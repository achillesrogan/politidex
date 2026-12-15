export default function ReadingFold({
  id,
  open = false,
  className = "",
  label,
  heading,
  children,
}: {
  id?: string;
  open?: boolean;
  className?: string;
  label?: string;
  heading: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <details className={"reading-fold" + (className ? " " + className : "")} id={id} open={open}>
      <summary aria-label={label}>{heading}</summary>
      <div className="reading-fold-body">{children}</div>
    </details>
  );
}
