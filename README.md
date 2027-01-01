# Baby food calendar

A desk calendar for planning a baby's meals: up to three a day, each with any foods you name, in grams. No build step and no dependencies.

Each food has one category: carbs, protein, veges, fruit or other. The month shows amounts by category, the week shows every food by name, and both list how much of each food to prepare for the planned meals not fed yet. New foods join the list as you type them in a meal; "Edit foods" renames, moves or removes them.

An empty day opens with the same meals as the last planned day before it. Add or remove meals on any day. On a phone the Week view opens at today.

The Month and Week views show the same plan. Meals still to feed are outlined; meals checked as fed are filled in and can carry how much was eaten (all, some or none) and a note. Repeating or copying a plan never changes later days that were already fed.

    npm run dev      # http://localhost:3400
    npm test

- `public/plan.js` foods, dates, amounts and totals (no DOM)
- `public/app.js` calendar page, flipping, day editor, backup
- `public/style.css` look, including the phone layout

Plans are saved in the browser's localStorage, so each browser and address has its own. Move them with Download backup and Open backup.
