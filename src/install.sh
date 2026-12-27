#!/bin/sh
# StartWiz downloads one verified, temporary picker. Only confirmed tools are installed.
# Keep the entire program inside a function so a truncated pipe cannot run a partial script.
startwiz_main() (
  set -eu
  umask 077
  base='https://github.com/BatchRouter/StartWiz/releases/download/v0.2.19'
  case "$(uname -s):$(uname -m)" in
    Linux:x86_64|Linux:amd64) file=startwiz-linux-x64 ;;
    Linux:arm64|Linux:aarch64) file=startwiz-linux-arm64 ;;
    Darwin:x86_64) file=startwiz-macos-x64 ;;
    Darwin:arm64) file=startwiz-macos-arm64 ;;
    *) echo 'StartWiz supports x64 and ARM64 on Linux and macOS. See https://batchrouter.github.io/StartWiz/#downloads' >&2; exit 1 ;;
  esac
  case "$file" in
    startwiz-linux-x64) expected='@linux-x64@' ;;
    startwiz-linux-arm64) expected='@linux-arm64@' ;;
    startwiz-macos-x64) expected='@macos-x64@' ;;
    startwiz-macos-arm64) expected='@macos-arm64@' ;;
  esac
  case "$expected" in *@*) echo 'Use the published script at https://batchrouter.github.io/StartWiz/install.sh' >&2; exit 1 ;; esac
  command -v curl >/dev/null || { echo 'StartWiz needs curl.' >&2; exit 1; }
  if command -v sha256sum >/dev/null; then hash() { sha256sum "$1"; }
  elif command -v shasum >/dev/null; then hash() { shasum -a 256 "$1"; }
  else echo 'Install sha256sum or shasum to verify StartWiz.' >&2; exit 1; fi
  if [ "$#" -eq 0 ] || [ "$1" = --plain ]; then
    # In curl | sh, stdin is the script. Read the actual selection from the terminal.
    if ! ( : </dev/tty ) 2>/dev/null; then
      echo 'Open an interactive terminal to choose Wiz tools.' >&2
      exit 1
    fi
    exec 3</dev/tty
  else
    exec 3</dev/null
  fi
  dir=$(mktemp -d "${TMPDIR:-/tmp}/startwiz.XXXXXXXX") || exit 1
  trap 'rm -f -- "$dir/startwiz"; rmdir -- "$dir"' EXIT
  trap 'exit 130' INT
  trap 'exit 143' TERM HUP
  printf '%s\n' 'Downloading StartWiz 0.2.19…' >&2
  curl -q -fsSL --proto '=https' --proto-redir '=https' --connect-timeout 15 --max-time 120 --retry 2 -o "$dir/startwiz" "$base/$file"
  actual=$(hash "$dir/startwiz")
  [ "${actual%% *}" = "$expected" ] || { echo 'StartWiz checksum mismatch. Nothing was run.' >&2; exit 1; }
  chmod 700 "$dir/startwiz"
  "$dir/startwiz" "$@" <&3
)
{ startwiz_main "$@"; }
