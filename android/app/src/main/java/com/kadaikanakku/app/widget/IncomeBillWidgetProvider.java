package com.kadaikanakku.app.widget;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.widget.RemoteViews;

import com.kadaikanakku.app.MainActivity;
import com.kadaikanakku.app.R;

/**
 * Android Home Screen Widget: Quick Bill & Other Income.
 * Tapping either action opens Kadai Kanakku directly to Billing or Other Income.
 */
public class IncomeBillWidgetProvider extends AppWidgetProvider {

    private static final int REQ_BILL = 1001;
    private static final int REQ_INCOME = 1002;

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int appWidgetId : appWidgetIds) {
            updateWidget(context, appWidgetManager, appWidgetId);
        }
    }

    static void updateWidget(Context context, AppWidgetManager appWidgetManager, int appWidgetId) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_income_bill);

        views.setOnClickPendingIntent(
            R.id.widget_btn_bill,
            buildDeepLinkIntent(context, "kadaikanakku://quick/bill", REQ_BILL)
        );
        views.setOnClickPendingIntent(
            R.id.widget_btn_income,
            buildDeepLinkIntent(context, "kadaikanakku://quick/income", REQ_INCOME)
        );

        appWidgetManager.updateAppWidget(appWidgetId, views);
    }

    private static PendingIntent buildDeepLinkIntent(Context context, String uriString, int requestCode) {
        Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(uriString), context, MainActivity.class);
        intent.addFlags(
            Intent.FLAG_ACTIVITY_NEW_TASK |
            Intent.FLAG_ACTIVITY_CLEAR_TOP |
            Intent.FLAG_ACTIVITY_SINGLE_TOP
        );
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        return PendingIntent.getActivity(context, requestCode, intent, flags);
    }
}
