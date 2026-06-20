#!/bin/bash
if [ -n "$GOOGLE_SERVICES_JSON" ]; then
  echo "$GOOGLE_SERVICES_JSON" > android/app/google-services.json
  echo "google-services.json written successfully"
fi