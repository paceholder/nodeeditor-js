## MODIFIED Requirements

### Requirement: Optional composite signatures
A port MAY have no composite signature, a single member, only value roles, or several members. The library SHALL NOT require every port to contain a mandatory member category. Required structural members, provided values, and required values SHALL remain distinct roles.

#### Scenario: Plain port
- **WHEN** a port declares only a type and no signature
- **THEN** it connects through the ordinary connection policy with no member mapping

#### Scenario: Distinct roles
- **WHEN** a socket declares mandatory `fluid` and `heat` members and an offered `label` value
- **THEN** the signature reports two required structural members and one provided value
