# Customise Tool

Run `clip-customize`. It starts Paperclip if needed, signs in, finds your company, then offers:

1. **List the agents** with their type and status.
2. **Add an agent** (all the Advanced questions), then wakes it.
3. **Remove an agent.** You must say yes; QuickClip first runs Paperclip's `db:backup`. If the backup fails, nothing is removed. Paperclip may refuse to delete an agent that has cost history; terminate it from Paperclip instead.
4. **Test the agents again.**
5. **Quit.**
