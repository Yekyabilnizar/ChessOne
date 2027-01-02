package id.chessone.app;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(UpdatePlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        // Besar huruf diatur oleh game. Tanpa ini, setelan huruf besar di HP membuat tata letaknya bergeser.
        if (getBridge() != null) getBridge().getWebView().getSettings().setTextZoom(100);
    }
}
