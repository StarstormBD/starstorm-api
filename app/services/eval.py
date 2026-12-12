"""The accuracy runs of the probabilistic structures (US5), as the accuracy tool stored them."""

from app.core.documents import present
from app.repositories.batch import EvalRunsRepository
from app.schemas.eval import EvalRun, Evaluation, Structure, StructureRuns


def get_evaluation(
    repository: EvalRunsRepository, structure: Structure | None, dataset: str | None
) -> Evaluation:
    query = {}
    if structure is not None:
        query["structure"] = structure.value
    if dataset is not None:
        query["dataset"] = dataset
    documents = repository.find(query)

    def runs(of: Structure) -> list[EvalRun]:
        found = [EvalRun(**present(d)) for d in documents if d.get("structure") == of.value]
        return sorted(found, key=lambda run: ((run.approx and run.approx.memoryBytes) or 0, run.id))

    wanted = [structure] if structure else list(Structure)
    return Evaluation(items=[StructureRuns(structure=of, runs=runs(of)) for of in wanted])
