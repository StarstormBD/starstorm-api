"""Reading MongoDB documents."""

from app.core.mongo import Document


def present(document: Document) -> Document:
    """The fields that have a value.

    A field without a value can be missing or null, depending on who wrote it: Spark stores an empty
    optional as null (e.g. `alerts.baseline`), the Scala services leave it out. To a reader both mean
    "not there", so both are left out.
    """
    return {field: value for field, value in document.items() if value is not None}
