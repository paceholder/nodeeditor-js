## ADDED Requirements

### Requirement: A theme key rereads the page's theme
The mounting component SHALL accept an optional `themeKey` prop, a string or a number. When its value changes, the view SHALL read the page's `--nodeeditor-*` custom properties again, after the commit that carried the new value and the effects of that commit have run. The first value SHALL cause no reread, an unchanged value SHALL cause none, and a change SHALL NOT remount the view.

#### Scenario: The page sets a property and changes the key
- **WHEN** the app changes a custom property on the container and passes a new `themeKey` in the same render
- **THEN** the view's theme has the new value and the view was not remounted

#### Scenario: The key does not change
- **WHEN** the app re-renders with the same `themeKey`
- **THEN** the view does not read the custom properties again
