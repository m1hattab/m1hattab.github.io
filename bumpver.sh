#!/bin/sh
# يحدّث رقم إصدار الموقع حتى تتحدث الصفحات المفتوحة عند الطالبات
cd "$(dirname "$0")";V=$(date +%Y%m%d%H%M);echo -n $V > version.txt
sed -i "s/<script id=\"m1ver\">(function(){var V=\"[0-9]*\"/<script id=\"m1ver\">(function(){var V=\"$V\"/" index.html demo.html
