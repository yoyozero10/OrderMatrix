# OrderMatrix

## Direction contract

The storefront presents Apple devices by product family and lets shoppers reach a configuration with as few steps as possible. A dark evergreen cover with a studio still life gives way to a warm, light catalog. The opening action jumps directly to the catalog. Family selectors, search, and filters stay together above the results.

Product pages put the gallery beside the price, available configurations, and purchase actions. Shopping flows use a readable main column and a sticky order summary when space allows. Account forms use a quiet two-column layout that collapses to one column. The admin workspace uses the same type, color, and controls with denser navigation and data.

## Foundations

- Canvas `#f8f8f3`, white panels, ink `#182a22`, secondary ink `#52635a`, and borders `#dce3da`.
- Evergreen `#215845` for actions, selections, and focus. Lime `#daf39c` for the main action on the dark cover.
- Space Grotesk for display headings and Segoe UI for body text, with Vietnamese glyph coverage.
- Compact corner radii on forms and operator surfaces. Larger radii frame the cover and photography.
- Transitions respond to a specific action. Catalog updates keep the current results in place until the response arrives. Honor reduced-motion preferences.

## Interaction

- Use real links for navigation and buttons for changes to the current view.
- Keep visible keyboard focus and describe state changes with accessible labels.
- Distinguish empty results from a failed request. Preserve the query when retrying.
- Use product and inventory data from the API. The cover is editorial imagery.
