package no.dekkord.spill;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import java.io.File;
import java.io.FileNotFoundException;

/** Gir andre apper lesetilgang til én fil om gangen når dere trykker «Del eller lagre». */
public class Filer extends ContentProvider {
  static final String MAPPE = "deling", ADRESSE = "no.dekkord.spill.filer";

  private File fil(Uri uri) throws FileNotFoundException {
    String navn = uri.getLastPathSegment();
    if (navn == null || navn.contains("/") || navn.startsWith(".")) throw new FileNotFoundException();
    File f = new File(new File(getContext().getCacheDir(), MAPPE), navn);
    if (!f.isFile()) throw new FileNotFoundException();
    return f;
  }

  @Override public boolean onCreate() { return true; }
  @Override public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException {
    if (!"r".equals(mode)) throw new FileNotFoundException();
    return ParcelFileDescriptor.open(fil(uri), ParcelFileDescriptor.MODE_READ_ONLY);
  }
  @Override public String getType(Uri uri) {
    String n = String.valueOf(uri.getLastPathSegment());
    return n.endsWith(".png") ? "image/png" : n.endsWith(".json") ? "application/json" : "application/octet-stream";
  }
  @Override public Cursor query(Uri uri, String[] felt, String hvor, String[] arg, String rekkefolge) {
    String[] alle = felt != null ? felt : new String[] { OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE };
    MatrixCursor c = new MatrixCursor(alle, 1);
    try {
      File f = fil(uri); Object[] rad = new Object[alle.length];
      for (int i = 0; i < alle.length; i++) rad[i] = OpenableColumns.DISPLAY_NAME.equals(alle[i]) ? f.getName() : OpenableColumns.SIZE.equals(alle[i]) ? (Object) f.length() : null;
      c.addRow(rad);
    } catch (FileNotFoundException e) { /* Tomt svar */ }
    return c;
  }
  @Override public Uri insert(Uri uri, ContentValues v) { return null; }
  @Override public int delete(Uri uri, String hvor, String[] arg) { return 0; }
  @Override public int update(Uri uri, ContentValues v, String hvor, String[] arg) { return 0; }
}
