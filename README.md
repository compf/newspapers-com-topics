# Newspaper topic finder

Makes a random list of newspapers.com searches: a topic, plus a random date range from the years it was in the news.

    ./start.sh          # then open http://localhost:8000

The page needs the small server because browsers block pages opened straight from disk from reading the topic files.
newspapers.com asks for a subscription to read most pages it finds.

## Adding topics

The topics are in the `topics` folder, one file per first letter (`a.json` to `z.json`), sorted alphabetically. Terms that
start with a digit are in `0-9.json`. To add one, put a line anywhere in the list and reload the page:

    {"term": "Barack Obama", "start": "2007", "end": "2017", "category": "person", "region": "US"},

| Field | |
|---|---|
| `term` | Searched as an exact phrase. |
| `start`, `end` | `1912`, `1912-04` or `1912-04-15`. A bare year or month means all of it. Leave out `end` if the topic is still current. |
| `category` | Optional. Any word; a new one gets its own checkbox. |
| `region` | Optional: US, UK, IE, CA, AU, NZ, ZA or WORLD (the default). It filters topics; it doesn't limit the search to papers from there. |

The same term can be listed twice with different years, for example a place and a disaster that happened there.
Every line but the last needs a comma at the end. The page names any file or entry it can't read and loads the
rest. The order of lines and the choice of file are only for your overview; the page reads all of these files, but not
files with other names.

## How the random pick works

It picks a random day in the chosen years, then a topic that was current on that day, favouring short-lived topics over
ones that run for centuries. The date range contains that day, lasts at least 62 days and stays inside the topic's years.
Papers from before 1850 are scarce, so ranges there are at least 6 months, and before 1800 a year, where the topic and
the "Longest date range" setting allow it. The numbers are at the top of `generator.js`.
