## ADDED Requirements

### Requirement: Live demo site
A workflow SHALL build the demo site from the `main` branch with the script `demo:site` on every push to it and deploy the result as the project's GitHub Pages site; a pull request to `main` SHALL only build it. Only the deploy job SHALL have write access, limited to the Pages site and the identity token the deploy needs; the build job SHALL only read repository contents. Every third-party action in the workflow SHALL be referenced by full commit identifier with the version in a comment.

#### Scenario: Push to main
- **WHEN** a commit is pushed to `main`
- **THEN** the workflow builds the demo and deploys it to the Pages site

#### Scenario: Pull request
- **WHEN** a pull request to `main` is opened or updated
- **THEN** the workflow builds the demo and deploys nothing

#### Scenario: Least access
- **WHEN** the workflow file is read
- **THEN** the build job can only read contents, and only the deploy job may write to Pages and request an identity token
