# 024 – Run the PR title check on `pull_request`

## Status

done

## Problem / motivation

GitHub's default Actions event policy blocks `pull_request_target` in public repositories. The Conventional Commit title check only needs read access to the pull request.

## Scope and approach

Use `pull_request` in `.github/workflows/pr-title.yml` with the existing activity types, read permission, and title rules. Keep the default Actions event policy in place.

## How to verify

Run `npm run check`. On GitHub, confirm the title job runs when a pull request opens or its title changes.

## Depends on

None.
