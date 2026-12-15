# AskMyDocs

AskMyDocs is a private PDF search and cited question-answering workspace. [Live demonstration](https://askmydocs-production.vercel.app)

The release runs on Vercel Python Functions with PostgreSQL, private Supabase Storage, local ONNX MiniLM embeddings, native FAISS and Tesseract OCR. Eligible users can upload PDFs, search their contents privately, and open exact cited pages. Gemini is opt-in and screened before any outbound request.

The live demo is invitation-only for eligible adults in India. Keep private or confidential material out of Gemini requests. The built-in screening is heuristic. Production and Preview share the app-level Gemini budget.

This branch is the proposed source snapshot for the live application plus the local audit fixes. The source snapshot omits private configuration and artifacts. The Linux release check prepares the pinned public model and OCR assets, uses a disposable PostgreSQL database, and runs synthetic backend and frontend tests. It does not contact Production or Gemini.
