# 🐄 CattleEye - Project Tasks & Roadmap

This document outlines the upcoming features, model improvements, and system updates for **CattleEye**.

---

## 🔐 1. User Authentication & Profile Management
- [ ] **User Login & Registration**
  - [ ] Implement email/password and phone OTP authentication (crucial for rural/field accessibility).
  - [ ] Integrate social login options (Google/Apple).
  - [ ] Add "Forgot Password" and account recovery flows.
- [ ] **User Roles & Profiles**
  - [ ] Create user profile pages (Farmer, Veterinarian, Buyer/Seller).
  - [ ] Build a "My Herd" dashboard to save and track scanned cattle over time.

---

## 🧠 2. AI Model Enhancements
- [ ] **Model Accuracy & Expansion**
  - [ ] Collect and annotate more diverse datasets (varying lighting, angles, and backgrounds).
  - [ ] Retrain/fine-tune the model to support additional indigenous and crossbred cattle varieties.
  - [ ] Optimize model weights (quantization/pruning) for faster on-device (offline) inference.
- [ ] **Health & Trait Estimation**
  - [ ] Explore adding Body Condition Scoring (BCS) or weight estimation based on visual scans.
  - [ ] Add basic visible disease/symptom detection (e.g., skin lesions, eye infections).

---

## 📸 3. Smart Scan & Low-Confidence Handling
- [ ] **Confidence Threshold Logic**
  - [ ] Define a minimum confidence score threshold (e.g., `< 75%`).
  - [ ] Trigger a "Low Confidence / Unclear Scan" prompt instead of displaying inaccurate results.
- [ ] **Guided Rescan UX**
  - [ ] Add an on-screen camera overlay/stencil showing the ideal angle (e.g., side profile or clear muzzle/head shot).
  - [ ] Implement real-time lighting and blur detection warnings before the user captures the image.
  - [ ] Provide actionable tips (e.g., *"Move closer"*, *"Ensure better lighting"*, *"Keep the camera steady"*).

---

## 🛒 4. Cattle Marketplace
- [ ] **Listing Management**
  - [ ] Allow verified users to list cattle for sale directly from their "My Herd" scan history.
  - [ ] Auto-attach AI-verified breed data and scan timestamps to listings for buyer trust.
  - [ ] Support uploading multiple photos, videos, age, milk yield, and asking price.
- [ ] **Search, Filter & Communication**
  - [ ] Add filters by breed, price range, location/distance, age, and milk capacity.
  - [ ] Implement in-app chat or direct call/WhatsApp integration between buyers and sellers.
  - [ ] Add a "Report Listing" and seller verification badge system to prevent fraud.

---

## 🧬 5. Breeding & Genetics Section
- [ ] **Breeding Matchmaker**
  - [ ] Suggest compatible breeds/bulls based on the scanned cow's breed and desired traits (e.g., higher milk yield, disease resistance, climate adaptability).
- [ ] **Breeding Cycle Tracker**
  - [ ] Add a calendar/reminder tool to track heat cycles, artificial insemination (AI) dates, and expected calving dates.
- [ ] **AI Centers & Vet Directory**
  - [ ] Integrate a directory of nearby Artificial Insemination centers, certified vets, and semen banks.

---

## 💡 6. Additional Recommended Updates
- [ ] **Offline-First Mode**
  - [ ] Cache model inference and scan history locally so farmers can scan cattle in areas with zero internet connectivity and sync later.
- [ ] **Multi-Language Support (Localization)**
  - [ ] Add regional language support (e.g., Hindi, Punjabi, Marathi, Gujarati, Tamil, etc.) with voice-assisted guidance for broader adoption.
- [ ] **Vaccination & Health Logs**
  - [ ] Allow users to log vaccination schedules, deworming dates, and medical history per animal.
  - [ ] Send push notifications for upcoming vaccinations.
- [ ] **Analytics & Reporting**
  - [ ] Generate downloadable PDF health/breed certificates for insurance or loan applications.
- [ ] **Bug Fixes & Performance**
  - [ ] Reduce app startup time and camera initialization lag.
  - [ ] Improve image compression before cloud uploads to save user mobile data.