# Read .env.local beside the repo root. It is ignored by git.
# Usage in a shell script: . "$(dirname "$0")/env.sh"
_env_sh_dir=$(cd -- "$(dirname -- "$0")" && pwd)
if [ -f "$_env_sh_dir/../.env.local" ]; then
  while IFS= read -r _env_line || [ -n "$_env_line" ]; do
    case "$_env_line" in ''|\#*) continue ;; esac
    case "$_env_line" in *=*) ;; *) continue ;; esac
    _env_key=${_env_line%%=*}
    _env_val=${_env_line#*=}
    case "$_env_key" in ''|*[!A-Za-z0-9_]*) continue ;; esac
    case "$_env_val" in
      \"*\") _env_val=${_env_val#\"}; _env_val=${_env_val%\"} ;;
      \'*\') _env_val=${_env_val#\'}; _env_val=${_env_val%\'} ;;
    esac
    eval "_env_cur=\${$_env_key-__RETAKE_UNSET__}"
    if [ "$_env_cur" = "__RETAKE_UNSET__" ]; then
      export "$_env_key=$_env_val"
    fi
  done < "$_env_sh_dir/../.env.local"
fi
unset _env_sh_dir _env_line _env_key _env_val _env_cur
: "${RETAKE_ROOT:=${TMPDIR:-/tmp}/retake}"
: "${RETAKE_DATA:=$RETAKE_ROOT/data}"
: "${RETAKE_PROJECT:=$RETAKE_ROOT/project}"
: "${RETAKE_TEST:=$RETAKE_ROOT/test-project}"
: "${RETAKE_TEST_HOME:=$RETAKE_ROOT/test-home}"
: "${RETAKE_OUT:=$RETAKE_ROOT/shots}"
: "${RETAKE_REVIEW:=$RETAKE_ROOT/review}"
: "${RETAKE_REPO:=$RETAKE_ROOT/repo}"
: "${RETAKE_BIND:=127.0.0.1}"
: "${RETAKE_PORT:=8772}"
export RETAKE_ROOT RETAKE_DATA RETAKE_PROJECT RETAKE_TEST RETAKE_TEST_HOME RETAKE_OUT RETAKE_REVIEW RETAKE_REPO RETAKE_BIND RETAKE_PORT
