# Baby food calendar

A desk calendar for planning a baby's meals: up to three a day, each with grams of rice, beef, veges and eggs. No build step and no dependencies.

"Meals a day" sets how many meals a new day opens with. Any single day can still have more or fewer.

The Month and Week views show the same plan. Meals still to feed are outlined; meals checked as fed are filled in and can carry a note. Repeating or copying a plan never changes later days that were already fed.

    npm run dev      # http://localhost:3400
    npm test

- `public/plan.js` dates, amounts and totals (no DOM)
- `public/app.js` calendar page, flipping, day editor, backup
- `public/style.css` look, including the phone layout

Each food shows the page's total and, once some meals are done, how much is left to prepare from today on.

Plans are saved in the browser's localStorage, so each browser and address has its own. Move them with Download backup and Open backup.
