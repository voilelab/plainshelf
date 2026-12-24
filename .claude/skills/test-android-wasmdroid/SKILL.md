---
description: "Use when an Android app change needs checking on a running Android and no device or KVM emulator is available: install the debug APK in wasmdroid, an arm64 Android that runs in a browser tab. Triggers on: 測 Android, 實機確認, test the APK, Android manual verification, L5 Android check, wasmdroid."
name: "test-android-wasmdroid"
tools: [read, bash, grep, glob, edit]
argument-hint: "Optional: PR number, APK path, or the behavior to check"
---

Read and follow the complete shared workflow before acting:

[Shared wasmdroid workflow](../../../docs/development/agent/workflows/test-android-wasmdroid.md).

Open the linked file explicitly; this entry point only supplies Claude Code
discovery metadata. The workflow contains the task instructions.
