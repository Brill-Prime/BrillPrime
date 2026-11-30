# Branching and Pull Requests

- main: stable, release-ready.
- preview: integration and QA.
- feature/<short-name>: feature work.
- fix/<short-name>: bug fixes.
- chore/<short-name>: maintenance.

Work on scoped branches. PRs for feature/fix/chore changes target preview. Release changes move from preview to main through a reviewed PR. Avoid direct work on shared branches and never force-push them. PRs must describe scope, verification, risks and database impact.