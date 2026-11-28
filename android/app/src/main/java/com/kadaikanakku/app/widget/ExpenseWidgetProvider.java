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
 * Android Home Screen Widget: One-tap Quick Shop Expense.
 * Opens Kadai Kanakku directly to Shop Expense with amount input focused.
 */
public class ExpenseWidgetProvider extends AppWidgetProvider {

    private static final int REQ_EXPENSE = 1003;

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int appWidgetId : appWidgetIds) {
            updateWidget(context, appWidgetManager, appWidgetId);
        }
    }

    static void updateWidget(Context context, AppWidgetManager appWidgetManager, int appWidgetId) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_expense);

        Intent intent = new Intent(
            Intent.ACTION_VIEW,
            Uri.parse("kadaikanakku://quick/expense"),
            context,
            MainActivity.class
        );
        intent.addFlags(
            Intent.FLAG_ACTIVITY_NEW_TASK |
            Intent.FLAG_ACTIVITY_CLEAR_TOP |
            Intent.FLAG_ACTIVITY_SINGLE_TOP
        );
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        PendingIntent pendingIntent = PendingIntent.getActivity(context, REQ_EXPENSE, intent, flags);
        views.setOnClickPendingIntent(R.id.widget_expense_root, pendingIntent);

        appWidgetManager.updateAppWidget(appWidgetId, views);
    }
}
