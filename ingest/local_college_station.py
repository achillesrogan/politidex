"""Wave 4D local official ingest wrapper."""
from local_wave4d import build_jurisdiction, download_jurisdiction, main_jurisdiction

SLUG = "college-station"


def build(pages, member_pages=None, retrieved_at=None):
    return build_jurisdiction(SLUG, pages, member_pages, retrieved_at)


def download_pages(raw=None):
    return download_jurisdiction(SLUG, raw)


def main(argv=None):
    return main_jurisdiction(SLUG, argv)


if __name__ == "__main__":
    main()
