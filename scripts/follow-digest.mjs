if (!process.argv.includes("--dry-run")) {
  console.error("follow-digest sends nothing. Pass --dry-run to print a preview.");
  process.exit(1);
}

console.log("dry run: no message sent");
console.log("preview: there is no follow list to render while POLITIDEX_FOLLOWS is off");
