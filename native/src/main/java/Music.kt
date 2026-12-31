package app.hush.nativeplayer

import android.content.*
import android.graphics.*
import android.net.Uri
import android.provider.MediaStore.Audio.Media as Audio
import android.util.LruCache
import android.util.Size
import android.widget.ImageView
import androidx.core.graphics.ColorUtils
import androidx.media3.common.*
import java.util.concurrent.Executors
import kotlin.math.*

data class Song(val uri:Uri,val title:String,val artist:String,val album:String,val seconds:Int,val albumId:Long) {
    val id=uri.toString()
    val item by lazy { MediaItem.Builder().setUri(uri).setMediaId(id).setMediaMetadata(
        MediaMetadata.Builder().setTitle(title).setArtist(artist).setAlbumTitle(album).build()).build() }
}
fun scan(context:Context):List<Song> = buildList {
    val fields=arrayOf(Audio._ID,Audio.TITLE,Audio.ARTIST,Audio.ALBUM,Audio.DURATION,Audio.ALBUM_ID)
    context.contentResolver.query(Audio.EXTERNAL_CONTENT_URI,fields,null,null,Audio.DATE_ADDED+" DESC")?.use { c ->
        while(c.moveToNext()){
            val uri=ContentUris.withAppendedId(Audio.EXTERNAL_CONTENT_URI,c.getLong(0))
            add(Song(uri,c.getString(1)?:"Unknown",c.getString(2)?.takeUnless{it=="<unknown>"}?:"Unknown artist",
                c.getString(3)?:"Unknown album", (c.getLong(4)/1000).takeIf{it in 1..604800}?.toInt()?:0, c.getLong(5)))
        }
    }
}
class Artwork(private val context:Context){
    private val pool=Executors.newFixedThreadPool(3)
    private val cache=object:LruCache<String,Bitmap>(32*1024){
        override fun sizeOf(key:String,value:Bitmap)=value.byteCount/1024
    }
    private val pending=mutableMapOf<String,MutableList<(Bitmap?)->Unit>>()

    fun get(song:Song,large:Boolean=false,done:(Bitmap?)->Unit){
        val k=song.id+large
        cache.get(k)?.let{done(it);return}

        pending[k]?.let{it.add(done);return}
        pending[k]=mutableListOf(done)
        pool.execute {
            val size=if(large)960 else 210
            val art=runCatching{context.contentResolver.loadThumbnail(song.uri,Size(size,size),null)}.getOrNull()
                ?:runCatching{context.contentResolver.loadThumbnail(ContentUris.withAppendedId(
                    android.provider.MediaStore.Audio.Albums.EXTERNAL_CONTENT_URI,song.albumId),Size(size,size),null)}.getOrNull()
                ?:placeholder(song)
            context.mainExecutor.execute{
                cache.put(k,art)
                pending.remove(k)?.forEach{it(art)}
            }
        }
    }
    fun bind(view:ImageView,song:Song,big:Boolean=false){
        view.tag=song.id
        view.setImageDrawable(null)
        get(song,big){if(it!=null&&view.tag==song.id)view.setImageBitmap(it)}
    }
    fun close(){pool.shutdownNow();pending.clear()}
}
private fun mix(a:Int,b:Int,t:Double)=ColorUtils.blendARGB(a,b,t.toFloat())
private fun contrast(a:Int,b:Int,r:Double):Int{
    val end=if(ColorUtils.calculateContrast(Color.WHITE,b)>ColorUtils.calculateContrast(Color.BLACK,b)) Color.WHITE else Color.BLACK
    return (0..20).map{mix(a,end,it/20.0)}.firstOrNull{ColorUtils.calculateContrast(it,b)>=r}?:end
}
fun swatches(b:Bitmap):List<Int>{
    val pixels=IntArray(2304)
    Bitmap.createScaledBitmap(b,48,48,true).getPixels(pixels,0,48,0,0,48,48)
    val bins=pixels.groupBy{it and 0xe0e0e0}.values.sortedByDescending{it.size}
    val out=mutableListOf<Int>()
    for(bin in bins){
        fun mean(shift:Int)=(bin.sumOf{(it shr shift) and 255}.toDouble()/bin.size).roundToInt()
        val c=Color.rgb(mean(16),mean(8),mean(0))
        if(out.all{dist(c,it)>55})out.add(c)
        if(out.size==6)break
    }
    return out
}
private fun dist(a:Int,b:Int)=sqrt(listOf(0,8,16).sumOf{(((a shr it) and 255)-((b shr it) and 255)).toDouble().pow(2)})
class Palette(p:List<Int>,mode:Int){
    private val colors=p.sortedByDescending{val a=listOf(Color.red(it),Color.green(it),Color.blue(it));a.max()-a.min()}
    private val primary=colors.first()
    private val second=colors.firstOrNull{dist(it,primary)>95}?:p.getOrElse(1){primary}
    private val low=p.minBy{ColorUtils.calculateLuminance(it)}
    private val high=p.maxBy{ColorUtils.calculateLuminance(it)}
    val paper=when(mode){2->Color.BLACK;1->mix(mix(low,p[0],.46),Color.BLACK,.77);else->mix(mix(p[0],high,.37),Color.WHITE,.78)}
    val ink=contrast(mix(if(mode==0)low else high,second,.23),paper,10.0)
    val accent=contrast(primary,paper,5.3)
    val muted=contrast(mix(ink,paper,.32),paper,4.8)
    val deck=mix(mix(second,low,.42),Color.BLACK,.69)
    val key=contrast(mix(primary,Color.WHITE,.35),deck,6.8)
    val deep=contrast(mix(low,Color.BLACK,.72),key,6.5)
    val pale=contrast(mix(high,Color.WHITE,.74),deck,10.0)
    val line=mix(ink,paper,.74)
    val track=mix(deck,key,.38)
}

// Match the reference's textural focal window instead of center-cropping faces.
fun focalPoint(bitmap:Bitmap):Float {
    val image=Bitmap.createScaledBitmap(bitmap,48,48,true)
    val ratio=bitmap.width.toFloat()/bitmap.height
    val across=ratio>1.95
    val span=(48*(if(across)1.95/ratio else ratio/1.95)).roundToInt().coerceIn(3,47)
    val bins=IntArray(48)
    for(y in 1..47)for(x in 1..47){
        val g=Color.green(image.getPixel(x,y))
        bins[if(across)x else y]+=abs(g-Color.green(image.getPixel(x-1,y)))+abs(g-Color.green(image.getPixel(x,y-1)))
    }
    return (0..48-span).maxBy{a->
        val f=a.toDouble()/(48-span)
        (a until a+span).sumOf{bins[it]}*(1-.65*abs(f-(if(across).5 else .38)))
    }.toFloat()/(48-span)
}

fun placeholder(song:Song):Bitmap{
    var hue=0
    for(c in song.artist+song.album)hue=(hue*31+c.code)%360
    val bitmap=Bitmap.createBitmap(300,300,Bitmap.Config.ARGB_8888)
    val canvas=Canvas(bitmap)
    canvas.drawColor(ColorUtils.HSLToColor(floatArrayOf(hue.toFloat(),.32f,.28f)))
    val brush=Paint(Paint.ANTI_ALIAS_FLAG).apply{
        color=ColorUtils.HSLToColor(floatArrayOf(hue.toFloat(),.42f,.78f))
        style=Paint.Style.STROKE;strokeWidth=2f
    }
    for(r in 40..136 step 16)canvas.drawCircle(210f,210f,r.toFloat(),brush)
    brush.style=Paint.Style.FILL;brush.color=Color.WHITE
    brush.typeface=Typeface.create("serif",Typeface.ITALIC);brush.textSize=48f
    canvas.drawText("hush.",24f,66f,brush)
    return bitmap
}
