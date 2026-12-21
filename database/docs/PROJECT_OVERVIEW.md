# Project Overview

CattleEye 2.0 is a web application that classifies the breed of an animal in an uploaded photo.
Live site: https://cattle-eye2-0.vercel.app

## What the current model recognises
`Jaffarabadi`, `bhadwari`, `murrah`, `nili-ravi`, `surti`

These are five **buffalo** breeds. Any other image, including a cow such as a Gir, is still assigned one of these five labels. There is no "unknown" result or confidence threshold.

## Working features
- Upload, drag and drop, or camera capture (10 MB limit, checked in the browser)
- Breed and confidence result, with the latest one kept in localStorage
- History with breed search, date filter and pagination
- Team page and Store page (marketplace, disease and breeding tools are "coming soon")

## Partly built
Authentication: a client for an external auth service and Login/Register pages exist, but they are not routed (see SYSTEM_ARCHITECTURE).

## Roadmap
See `../task.md`.
