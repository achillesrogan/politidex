import Link from "next/link";

export default function BrandLink() {
  return (
    <Link className="brand" href="/">
      Politidex<span>Record reader</span>
    </Link>
  );
}
