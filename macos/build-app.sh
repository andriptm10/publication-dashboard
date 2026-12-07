#!/bin/zsh
set -euo pipefail

project_dir="${0:A:h:h}"
build_dir="$project_dir/dist"
app_name="STEAM-Voc Edu Publications"
app_dir="$build_dir/$app_name.app"
contents_dir="$app_dir/Contents"
macos_dir="$contents_dir/MacOS"
resources_dir="$contents_dir/Resources"

mkdir -p "$macos_dir" "$resources_dir"
cp "$project_dir/macos/Info.plist" "$contents_dir/Info.plist"
cp "$project_dir/icons/icon-512.png" "$resources_dir/AppIcon.png"

clang \
  -O2 \
  -fobjc-arc \
  -mmacosx-version-min=12.0 \
  -framework AppKit \
  -framework WebKit \
  "$project_dir/macos/PublicationDashboardApp.m" \
  -o "$macos_dir/PublicationDashboard"

codesign --force --deep --sign - "$app_dir"

rm -f "$build_dir/$app_name.zip"
ditto -c -k --sequesterRsrc --keepParent "$app_dir" "$build_dir/$app_name.zip"

echo "$app_dir"
echo "$build_dir/$app_name.zip"
