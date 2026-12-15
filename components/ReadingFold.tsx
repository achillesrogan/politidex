export default function ReadingFold({
  id,
  open = false,
  className = "",
  heading,
  children,
}: {
  id?: string;
  open?: boolean;
  className?: string;
  heading: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <details className={"reading-fold" + (className ? " " + className : "")} id={id} open={open}>
      <summary>{heading}</summary>
      <div className="reading-fold-body">{children}</div>
    </details>
  );
}
