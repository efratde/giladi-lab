# Giladi Lab website

Static site for the Spatial Plant Ecology Lab (Prof. Itamar Giladi, Ben-Gurion University), served by GitHub Pages.

## How it stays up to date
A GitHub Action (`.github/workflows/update.yml`) runs every Monday and can be run by hand from the **Actions** tab:

* **People & News** are read from the lab Google Sheet (tabs `People` and `News`). The sheet ID is stored as the repository variable `SHEET_ID` (Settings → Secrets and variables → Actions → Variables). The sheet must be viewable by anyone with the link.
* **Publications** are pulled from [OpenAlex](https://openalex.org): the lab list from Itamar's ORCID, and a full personal list for every person who has an `orcid` or `openalex` value in the sheet.

## Editing
| What | Where |
|---|---|
| Add / move a person (current → alumni) | Google Sheet, `People` tab (`status` = `current` or `alumni`) |
| Post news | Google Sheet, `News` tab |
| A person's photo | upload to `assets/img/`, put the path in the sheet's `photo` column |
| Projects, study sites | `data/projects.json` |
| Fun facts on the home page (with the paper each comes from) | `data/funfacts.json` |
| Hide a wrongly matched paper | add its title to `data/publications_exclude.txt` |
| A paper missing from OpenAlex | add it to `data/publications_manual.json` |

### People columns
`id, name, role, status, order, project, bio, photo, orcid, openalex, email, website`
