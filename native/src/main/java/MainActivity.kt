package app.hush.nativeplayer

import android.app.Activity
import android.content.*
import android.content.pm.PackageManager
import android.graphics.*
import android.graphics.drawable.*
import android.os.*
import android.text.*
import android.util.*
import android.view.*
import android.view.inputmethod.InputMethodManager
import android.widget.*
import androidx.core.graphics.PathParser
import androidx.core.view.*
import androidx.media3.common.*
import androidx.media3.common.util.UnstableApi
import androidx.media3.session.*
import androidx.media3.session.MediaController
import android.graphics.Color
import android.graphics.Path
import expo.modules.hushlibrary.PlaybackService
import kotlin.math.*

@UnstableApi
class MainActivity:Activity() {
    private val prefs by lazy { getSharedPreferences("native",0) }
    private val art by lazy { Artwork(this) }
    private lateinit var root:FrameLayout
    private lateinit var future:com.google.common.util.concurrent.ListenableFuture<MediaController>
    private var controller:MediaController?=null
    private val player get()=PlaybackService.recovery?.player
    private var songs=listOf<Song>()
    private var index=mapOf<String,Song>()
    private var current:Song?=null
    private var startupCover:Song?=null
    private var reported=false
    private var ready=false
    private var scanned=false
    private var safeTop=32
    private var height=820
    private var scale=3f
    private var page=0
    private var screenName=""
    private val stack=mutableListOf<String>()
    private var query=""
    private var group="All songs"
    private var homeTab=0
    private var rotationIndex=0
    private var edition=0
    private var mode=0
    private var layout=0
    private var backdrop=1
    private var palette=Palette(listOf(0xff442219.toInt(),0xffdda987.toInt()),0)
    private val likes by lazy { prefs.getStringSet("likes",emptySet())!!.toMutableSet() }
    private val lists by lazy { prefs.getStringSet("lists",emptySet())!!.toMutableSet() }
    private val positions=mutableMapOf<String,kotlin.Pair<Int,Int>>()
    private var visibleList:ListView?=null
    private var timerView:TextView?=null
    private var slider:SeekBar?=null
    private var progress:View?=null
    private val counts by lazy { getSharedPreferences("hush.plays",0) }
    private val print get()=edition==0
    private val ink get()=palette.ink
    private val paper get()=palette.paper
    private val accent get()=palette.accent
    private val muted get()=palette.muted
    private val line get()=palette.line
    private val key get()=palette.key
    private val deck get()=palette.deck
    private val pale get()=palette.pale
    private val deep get()=palette.deep
    private val running get()=player?.playWhenReady==true && player?.playbackState!=Player.STATE_ENDED
    private val permission get()=if(Build.VERSION.SDK_INT>=33)"android.permission.READ_MEDIA_AUDIO" else "android.permission.READ_EXTERNAL_STORAGE"
    private fun dp(n:Int)=(n*scale).roundToInt()
    private fun clock(s:Int)="%d:%02d".format(s/60,s%60)
    private fun immersive(){
        WindowCompat.setDecorFitsSystemWindows(window,false)
        WindowCompat.getInsetsController(window,window.decorView).apply{
            systemBarsBehavior=WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            hide(WindowInsetsCompat.Type.systemBars())
        }
    }
    override fun onWindowFocusChanged(focus:Boolean){super.onWindowFocusChanged(focus);if(focus) immersive()}
    override fun onCreate(state:Bundle?){
        super.onCreate(state)
        edition=prefs.getInt("edition",0);mode=prefs.getInt("mode",0)
        layout=prefs.getInt("layout",0);backdrop=prefs.getInt("background",1)
        immersive()
        root=FrameLayout(this)
        root.setBackgroundColor(Color.rgb(20,20,20))
        setContentView(root)
        root.addOnLayoutChangeListener{_,_,_,r,b,_,_,oldR,oldB->
            if(r>0 && (oldR!=r||oldB!=b)){
                scale=r/360f;height=(b/scale).roundToInt()
                safeTop=((root.rootWindowInsets?.displayCutout?.safeInsetTop?:0)/scale).roundToInt()
                if(ready) root.post{render()}
            }
        }
        val intro=ImageView(this).apply{setImageResource(R.drawable.hush_intro)}
        root.addView(intro,FrameLayout.LayoutParams(-2,-2,Gravity.CENTER))
        (intro.drawable as AnimatedVectorDrawable).start()
        val word=TextView(this).apply{
            text="hush.";setTextColor(Color.rgb(228,254,114));textSize=38f
            typeface=Typeface.create("serif",Typeface.BOLD_ITALIC);letterSpacing=-.07f
            alpha=0f;translationY=resources.displayMetrics.density*51
        }
        root.addView(word,FrameLayout.LayoutParams(-2,-2,Gravity.CENTER))
        word.animate().alpha(1f).setStartDelay(670).setDuration(200).start()
        if(checkSelfPermission(permission)==PackageManager.PERMISSION_GRANTED) refresh()
        else root.post{ready=true;render()}
        future=MediaController.Builder(this,SessionToken(this,ComponentName(this,PlaybackService::class.java))).buildAsync()
        future.addListener({
            if(!isDestroyed){
                controller=runCatching{future.get()}.getOrNull()
                player?.addListener(listener)
                startIfReady()
            }
        },mainExecutor)
        root.postDelayed(ticker,300)
    }
    private val listener=object:Player.Listener{
        override fun onMediaItemTransition(item:MediaItem?, reason:Int){
            if(!ready)return
            index[item?.mediaId]?.let{select(it)}
        }
        override fun onPlayWhenReadyChanged(value:Boolean,reason:Int){if(ready) scheduleRender()}
        override fun onPlayerError(error:PlaybackException){toast("Could not play this file");scheduleRender()}
        override fun onPlaybackStateChanged(state:Int){if(state==Player.STATE_ENDED)scheduleRender()}
    }
    private val ticker=object:Runnable{
        override fun run(){
            val ms=player?.currentPosition?:0
            timerView?.text=clock((ms/1000).toInt())
            slider?.let{if(!it.isPressed)it.progress=(ms/100).toInt()}
            progress?.invalidate()
            root.postDelayed(this,300)
        }
    }
    override fun onResume(){
        super.onResume()
        if(ready&&!scanned&&checkSelfPermission(permission)==PackageManager.PERMISSION_GRANTED)refresh()
    }
    override fun onDestroy(){
        root.removeCallbacks(ticker)
        player?.removeListener(listener)
        MediaController.releaseFuture(future)
        art.close()
        super.onDestroy()
    }
    override fun onRequestPermissionsResult(code:Int,permissions:Array<out String>,result:IntArray){
        super.onRequestPermissionsResult(code,permissions,result)
        if(result.firstOrNull()==PackageManager.PERMISSION_GRANTED)refresh() else render()
    }
    private fun refresh(){
        Thread{
            val saved=getSharedPreferences("hush.queue.v1",0)
            val restored=runCatching{
                val ids=org.json.JSONArray(saved.getString("items","[]"))
                ids.optString(saved.getInt("index",0))
            }.getOrNull()
            val all=runCatching{scan(applicationContext)}.getOrDefault(emptyList())
            val byId=all.associateBy{it.id}
            val candidate=byId[restored]?:all.firstOrNull()
            if(candidate!=null)runOnUiThread{
                if(!isDestroyed&&!reported)art.get(candidate,true){}
            }
            // Build immutable metadata off the main thread before Media3 restores the order.
            if(!restored.isNullOrEmpty())all.forEach{it.item}
            getSharedPreferences("hush.plays",0).all
            runOnUiThread{if(!isDestroyed){
                songs=all;index=byId;scanned=true;startIfReady()
            }}
        }.start()
    }
    private fun startIfReady(){
        if(!scanned||controller==null)return
        val engine=PlaybackService.recovery?:return
        if(songs.isNotEmpty())engine.restore{index[it]?.item}
        ready=true
        val song=index[player?.currentMediaItem?.mediaId]?:songs.firstOrNull()
        if(song==null)render() else select(song)
    }
    private fun select(s:Song){
        current=s;rotationIndex=0
        if(reported)scheduleRender()
        else {
            startupCover=s
            root.postDelayed({if(!reported&&startupCover==s&&!isDestroyed)scheduleRender()},150)
        }
        art.get(s,true){bitmap->
            if(s==current&&!isDestroyed){
                if(!reported){
                    reported=true
                    root.postOnAnimation { root.postOnAnimation {
                        if(!isDestroyed){
                            reportFullyDrawn()
                            Log.i("HushNativeTiming","Home and artwork ready ${SystemClock.elapsedRealtime()-android.os.Process.getStartElapsedRealtime()} ms")
                        }
                    }}
                }
                palette=Palette(bitmap?.let{swatches(it)}?:listOf(0xff442219.toInt(),0xffdda987.toInt()),mode)
                scheduleRender()
            }
        }
    }
    private var pending=false
    private fun scheduleRender(){
        if(pending)return
        pending=true
        root.postOnAnimation{pending=false;if(!isDestroyed)render()}
    }
    private fun queue():List<Song>{
        val engine=PlaybackService.recovery?:return songs
        val p=engine.player
        if(p.mediaItemCount==0)return songs
        return engine.order(p.shuffleModeEnabled).mapNotNull{index[p.getMediaItemAt(it).mediaId]}
    }
    private fun play(s:Song,from:List<Song>?=null){
        val p=player?:return
        val existing=(0 until p.mediaItemCount).firstOrNull{p.getMediaItemAt(it).mediaId==s.id}
        if(from==null&&existing!=null)p.seekTo(existing,0)
        else {
            val order=from?:songs
            p.shuffleModeEnabled=false
            p.setMediaItems(order.map{it.item},order.indexOf(s).coerceAtLeast(0),0)
        }
        if(p.playbackState==Player.STATE_IDLE||p.playerError!=null)p.prepare()
        p.play()
    }
    private fun toggle(){
        val p=player?:return
        if(running)p.pause() else if(p.mediaItemCount==0||p.playbackState==Player.STATE_ENDED)current?.let{play(it)}
        else {if(p.playbackState==Player.STATE_IDLE)p.prepare();p.play()}
    }
    private fun skip(next:Boolean){
        val p=player?:return
        if(p.mediaItemCount==0){play(songs[if(next&&songs.size>1)1 else 0]);return}
        if(next&&p.hasNextMediaItem())p.seekToNextMediaItem()
        else if(!next&&p.hasPreviousMediaItem())p.seekToPreviousMediaItem()
        else p.seekTo(0)
        p.play()
    }
    private fun toast(s:String)=Toast.makeText(this,s,Toast.LENGTH_SHORT).show()
    private fun open(name:String){stack.add(screenName);screenName=name;render()}
    private fun close(){
        screenName=stack.removeLastOrNull()?:""
        render()
    }
    override fun onBackPressed(){
        when{
            screenName!=""->close()
            page!=0->navigate(0)
            else->moveTaskToBack(true)
        }
    }
    private fun navigate(i:Int){
        if(i!=0)prefsY=0
        getSystemService(InputMethodManager::class.java).hideSoftInputFromWindow(root.windowToken,0)
        if(page==i) visibleList?.setSelection(0)
        page=i;render()
    }

    // Design units use the 360-wide Print reference. The content viewport
    // ends above the mini-player regardless of the device aspect ratio.
    private fun <T:View> FrameLayout.at(v:T,x:Int,y:Int,w:Int,h:Int):T{
        addView(v,FrameLayout.LayoutParams(dp(w),dp(h)).apply{leftMargin=dp(x);topMargin=dp(y)})
        return v
    }
    private fun tile(c:Int,border:Int?=null,r:Int=if(print)0 else 12)=GradientDrawable().apply{
        setColor(c);cornerRadius=dp(r).toFloat();if(border!=null)setStroke(dp(2),border)
    }
    private fun FrameLayout.panel(x:Int,y:Int,w:Int,h:Int,c:Int,border:Int?=null,r:Int=if(print)0 else 12,shadow:Boolean=false):FrameLayout{
        if(shadow&&print)at(View(context).apply{setBackgroundColor(accent)},x+4,y+4,w,h)
        return at(FrameLayout(context).apply{background=tile(c,border,r);clipToOutline=r>0},x,y,w,h)
    }
    private fun View.action(name:String,fn:()->Unit){
        contentDescription=name
        isFocusable=true
        setOnClickListener{fn()}
    }
    private fun FrameLayout.label(s:String,x:Int,y:Int,w:Int,h:Int,size:Int,c:Int=ink,bold:Boolean=false,
                                  center:Boolean=false,serif:Boolean=false,fn:(()->Unit)?=null):TextView{
        val t=TextView(context).apply{
            text=s;setTextColor(c);setTextSize(TypedValue.COMPLEX_UNIT_PX,size*scale)
            typeface=if(serif)Typeface.create("serif",Typeface.ITALIC)
                else if(bold)Typeface.create("sans-serif-black",Typeface.NORMAL) else Typeface.DEFAULT
            if(bold)letterSpacing=if(size>32)-.068f else -.035f
            gravity=if(center)Gravity.CENTER else Gravity.START or Gravity.CENTER_VERTICAL
            includeFontPadding=false;isSingleLine=true;ellipsize=TextUtils.TruncateAt.END
            if(fn!=null)action(s,fn)
        }
        return at(t,x,y,w,h)
    }
    private fun FrameLayout.heading(s:String,x:Int,y:Int,w:Int,size:Int=23,c:Int=accent)=
        label(if(print)s.uppercase() else s,x,y,w,40,size,c,edition!=1,false,edition==1)
    private val paths=mapOf(
        "Home" to "M3 10L12 2L21 10V21H14V15H10V21H3Z",
        "Library" to "M4 3V21M10 3V21M15 4L22 20",
        "Playlists" to "M3 5H21M3 11H14M3 17H10M20 12V18A3 3 0 1 1 14 18A3 3 0 1 1 20 18",
        "Almanac" to "M4 9V15M9 4V20M15 2V22M20 8V16",
        "Search" to "M17 10A7 7 0 1 1 3 10A7 7 0 1 1 17 10M15 15L21 21",
        "Settings" to "M3 7H14M18 7H21M3 17H6M10 17H21M18 7A2 2 0 1 1 14 7A2 2 0 1 1 18 7M10 17A2 2 0 1 1 6 17A2 2 0 1 1 10 17",
        "Play" to "M6 5Q6 3 8 4L20 11Q22 12 20 13L8 20Q6 21 6 19Z",
        "Pause" to "M6 5Q6 3 8 3H9Q10 3 10 5V19Q10 21 8 21Q6 21 6 19ZM14 5Q14 3 16 3Q18 3 18 5V19Q18 21 16 21Q14 21 14 19Z",
        "Next" to "M5 6Q5 4 7 5L16 11Q18 12 16 13L7 19Q5 20 5 18ZM20 5V19",
        "Like" to "M12 21L4 13C-3 5 7 0 12 7C17 0 27 5 20 13Z",
        "Shuffle" to "M3 6H6Q9 6 12 12T18 18H21M18 15L21 18L18 21M3 18H6Q8 18 9 16M15 8Q16 6 18 6H21M18 3L21 6L18 9",
        "Repeat" to "M4 11V9Q4 6 7 6H20L17 3M20 6L17 9M20 13V15Q20 18 17 18H4L7 15M4 18L7 21",
        "Queue" to "M3 5H21M3 11H12M3 17H10M16 12L22 16L16 20Z"
    )
    private fun FrameLayout.icon(name:String,x:Int,y:Int,w:Int,c:Int=ink,size:Int=21,fill:Boolean=false,fn:()->Unit):View{
        val path=PathParser.createPathFromPathData(paths.getValue(if(name=="Previous")"Next" else name))!!
        val brush=Paint(Paint.ANTI_ALIAS_FLAG).apply{
            color=c;strokeCap=Paint.Cap.ROUND;strokeJoin=Paint.Join.ROUND;strokeWidth=2f
            style=if(fill||name in listOf("Play","Pause","Next","Previous"))Paint.Style.FILL_AND_STROKE else Paint.Style.STROKE
        }
        return at(object:View(context){
            override fun onDraw(canvas:Canvas){
                val f=size*scale/24
                canvas.translate(width/2f,height/2f)
                canvas.scale(if(name=="Previous")-f else f,f)
                canvas.translate(-12f,-12f);canvas.drawPath(path,brush)
            }
        }.apply{action(name,fn)},x,y,w,w)
    }
    private fun FrameLayout.cover(s:Song,x:Int,y:Int,w:Int,h:Int=w,big:Boolean=false):ImageView{
        val v=at(ImageView(context).apply{scaleType=ImageView.ScaleType.CENTER_CROP;contentDescription=s.album},x,y,w,h)
        art.bind(v,s,big);return v
    }
    private fun FrameLayout.playButton(x:Int,y:Int,size:Int,color:Int=key,fg:Int=deep){
        if(print)panel(x+4,y+4,size,size,Color.rgb(17,17,17),r=0)
        panel(x,y,size,size,color,if(print)Color.rgb(17,17,17) else null,if(print)0 else size/2)
        icon(if(running)"Pause" else "Play",x,y,size,fg,size/2){toggle()}
    }
    private fun FrameLayout.button(s:String,x:Int,y:Int,w:Int,h:Int,on:Boolean=false,fn:()->Unit){
        label(s,x,y,w,h,14,if(on)paper else ink,false,true,fn=fn).background=tile(if(on)ink else paper,ink)
    }
    private fun FrameLayout.scroll(contentHeight:Int,w:Int=360):FrameLayout{
        val box=ScrollView(context).apply{isVerticalScrollBarEnabled=false;overScrollMode=View.OVER_SCROLL_NEVER}
        addView(box,FrameLayout.LayoutParams(-1,-1))
        val body=FrameLayout(context)
        box.addView(body,FrameLayout.LayoutParams(-1,dp(contentHeight)))
        return body
    }
    private fun render(){
        if(!ready||isDestroyed||height<360)return
        visibleList?.let{v->positions[v.tag.toString()]=v.firstVisiblePosition to (v.getChildAt(0)?.top?:0)}
        visibleList=null;timerView=null;slider=null;progress=null
        root.removeAllViews();root.setBackgroundColor(paper)
        val s=current
        if(s==null){
            val allowed=checkSelfPermission(permission)==PackageManager.PERMISSION_GRANTED
            root.label("hush.",21,safeTop+16,300,80,64,ink,true)
            root.heading(if(allowed)"No songs found" else "Your music, here.",21,height/2-50,324,30)
            root.label("Play music stored on this device.",21,height/2,320,38,17)
            root.button(if(allowed)"Scan again" else "Allow music access",21,height-100,318,58,true){
                if(allowed)refresh() else if(!prefs.getBoolean("asked",false)||shouldShowRequestPermissionRationale(permission)){
                    prefs.edit().putBoolean("asked",true).apply();requestPermissions(arrayOf(permission),1)
                } else startActivity(Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS,android.net.Uri.parse("package:"+packageName)))
            }
            return
        }
        if(screenName.isNotEmpty()){
            when(screenName){
                "player"->now(s)
                "queue"->queuePage(s)
                "settings","playerPrefs"->settings()
                else->detail()
            }
            return
        }
        val bottom=height-203
        val frame=root.panel(0,safeTop,360,bottom-safeTop,paper,r=0)
        when(page){
            0->frame.home(s)
            1,2->frame.library(bottom-safeTop)
            3->frame.almanac(bottom-safeTop)
            4->frame.search(bottom-safeTop)
        }
        mini(s,bottom)
    }
    private fun like(s:Song){
        if(!likes.add(s.id))likes.remove(s.id)
        prefs.edit().putStringSet("likes",likes.toSet()).apply();render()
    }
    private fun shuffle(){
        val p=player?:return
        if(p.mediaItemCount==0)play(songs.random(),songs.shuffled())
        p.shuffleModeEnabled=!p.shuffleModeEnabled
        render()
    }
    private fun repeatMode(){
        val p=player?:return
        p.repeatMode=(p.repeatMode+1)%3;render()
    }
    private fun mini(s:Song,y:Int)=with(root){
        val mini=panel(12,y,336,127,deck,if(print)accent else null)
        with(mini){
            cover(s,9,12,47)
            label(s.title,67,8,124,26,16,pale,true)
            label(s.artist,67,33,124,22,14,pale)
            at(View(context),0,0,191,62).action("Now playing"){open("player")}
            icon("Previous",191,14,42,pale,18){skip(false)}
            playButton(241,15,39)
            icon("Next",284,14,42,pale,18){skip(true)}
            progress=at(object:View(context){
                val brush=Paint()
                override fun onDraw(canvas:Canvas){
                    val fraction=(player?.currentPosition?:0)/1000f/max(1,s.seconds)
                    for(i in 0..42){
                        brush.color=if(i/43f<=fraction)key else palette.track
                        val x=dp(i*7).toFloat()
                        canvas.drawRect(x,0f,x+dp(5),height.toFloat(),brush)
                    }
                }
            },72,65,301,8)
            panel(2,82,332,1,palette.track,r=0)
            icon("Like",9,84,42,pale,19,s.id in likes){like(s)}
            icon("Shuffle",57,84,42,if(player?.shuffleModeEnabled==true)key else pale,19){shuffle()}
            icon("Repeat",103,84,42,pale,19){repeatMode()}
            if(player?.repeatMode!=0)label(if(player?.repeatMode==1)"1" else "•",133,82,14,18,11,key)
            panel(238,92,1,23,palette.track,r=0)
            icon("Queue",243,87,36,key,18){open("queue")}
            label("Queue",278,83,57,43,14,key){open("queue")}
        }
        panel(12,y+135,264,59,paper,line)
        listOf("Home","Library","Playlists","Almanac","Search").forEachIndexed{i,name->
            val x=if(i==4)289 else 22+i*64
            val w=if(i==4)58 else 46
            val by=if(i==4)y+135 else y+141
            if(i==4)panel(x,by,w,w,if(page==4)accent else paper,ink,if(print)0 else 28,true)
            else if(i==page)panel(x,by,w,w,accent,r=if(print)0 else 23)
            icon(name,x,by,w,if(i==page)paper else ink,21,i==0&&page==0){navigate(i)}
        }
    }
    private fun FrameLayout.home(s:Song){
        val order=queue()
        val offset=order.indexOf(s).coerceAtLeast(0)
        val plays=counts.all
        val cards=when(homeTab){
            0->songs.sortedBy{plays[it.id] as? Int ?:0}.take(10)
            1->songs.sortedByDescending{plays[it.id] as? Int ?:0}.take(10)
            else->songs.filter{it.id in likes}.take(10)
        }
        val scroll=scroll(600+max(cards.size,1)*62)
        val view=scroll.parent as ScrollView
        view.scrollTo(0,prefsY)
        view.setOnScrollChangeListener{_,_,y,_,_->prefsY=y}
        view.post{view.scrollTo(0,prefsY)}
        with(scroll){
            val logo=label("hush",18,1,140,55,44,ink,true)
            logo.letterSpacing=-.079f
            label(".",105,1,35,55,44,accent,true)
            panel(306,11,35,37,key,ink,if(print)0 else 18,true)
            icon("Settings",301,7,45,deep,22){open("settings")}
            panel(18,60,324,2,ink,r=0)
            val banner=panel(18,72,324,191,deck,null,if(print)0 else 14,true)
            with(banner){
                val hero=cover(s,0,0,324,191,true)
                hero.action("Now playing"){open("player")}
                hero.foreground=GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM,intArrayOf(0,0,0x99000000.toInt()))
                art.get(s,true){b->
                    if(b!=null){
                        val f=focalPoint(b)
                        val zoom=max(dp(324).toFloat()/b.width,dp(191).toFloat()/b.height)
                        hero.scaleType=ImageView.ScaleType.MATRIX
                        hero.imageMatrix=Matrix().apply{
                            setScale(zoom,zoom)
                            postTranslate((dp(324)-zoom*b.width)*f,(dp(191)-zoom*b.height)*f)
                        }
                    }
                }
                val title=label(if(print)s.title.uppercase() else s.title,14,115,236,34,24,Color.rgb(19,20,16),true)
                title.letterSpacing=-.05f;title.setBackgroundColor(key);title.setPadding(dp(7),0,dp(7),0)
                title.layoutParams.width=min(dp(236),title.paint.measureText(title.text.toString()).roundToInt()+dp(14))
                title.rotation=if(print)-2f else 0f
                val sub=label(s.artist+"  / "+clock(s.seconds),14,153,245,22,12,Color.WHITE)
                sub.setBackgroundColor(Color.BLACK);sub.setPadding(dp(7),0,dp(7),0)
                sub.layoutParams.width=min(dp(251),sub.paint.measureText(sub.text.toString()).roundToInt()+dp(14))
                playButton(261,125,48)
            }
            panel(18,276,324,1,line,r=0)
            heading("In rotation",18,278,143)
            label(if(rotationIndex==0)"CURRENT" else "UP NEXT",164,280,80,36,11,muted,true)
            listOf(-1,1).forEachIndexed{i,dir->
                button(if(dir<0)"‹" else "›",256+i*46,280,40,36){
                    rotationIndex=(rotationIndex+dir+order.size)%order.size;render()
                }
            }
            val rack=panel(17,324,326,106,Color.TRANSPARENT,r=0)
            rack.clipChildren=true
            for(j in listOf(-2,2,-1,1,0)){
                val a=order[(offset+rotationIndex+j+order.size*2)%order.size]
                val size=if(j==0)88 else 76
                val x=111+j*80+if(j==0)0 else 8
                val y=if(j==0)5 else 14
                val disc=rack.panel(x+size/3,y,size,size,Color.rgb(26,25,24),r=size/2)
                disc.addView(object:View(context){
                    val paint=Paint(Paint.ANTI_ALIAS_FLAG).apply{style=Paint.Style.STROKE;color=0x24ffffff;strokeWidth=scale*.6f}
                    override fun onDraw(canvas:Canvas){
                        for(i in 1..11)canvas.drawCircle(width*.5f,height*.5f,width*(.5f-i*.027f),paint)
                    }
                })
                disc.panel(size/3,size/3,size/3,size/3,accent,r=size/6)
                val sleeve=rack.cover(a,x,y,size)
                sleeve.foreground=tile(Color.TRANSPARENT,ink,0)
                sleeve.elevation=dp(3+2*(2-abs(j))).toFloat();sleeve.rotation=j*8f
                sleeve.action(a.title){if(j==0)play(a) else {rotationIndex=(rotationIndex+j+order.size)%order.size;render()}}
            }
            val focus=order[(offset+rotationIndex)%order.size]
            label(focus.title+" · "+focus.artist,90,418,180,23,12,ink,false,true){play(focus)}
            val played=order.count{(plays[it.id] as? Int ?:0)>0}
            if(print)panel(21,458,324,63,Color.rgb(23,24,18))
            val fair=panel(18,455,324,63,key,r=if(print)0 else 14)
            if(print)fair.background=tile(key,null,0).apply{setStroke(dp(2),Color.rgb(19,20,16),dp(4).toFloat(),dp(2).toFloat())}
            with(fair){
                label("${played*100/order.size}%",10,14,35,35,11,deep,true,true).background=tile(paper,null,19)
                label("Fair Shuffle",61,9,146,24,16,deep).typeface=Typeface.DEFAULT_BOLD
                label("$played of ${order.size} played · All songs",61,30,162,22,13,deep)
                label("Shuffle ↗",222,17,86,29,12,key,true,true){
                    val next=order.shuffled().sortedBy{counts.getInt(it.id,0)}
                    play(next.first(),next)
                }.background=tile(deck)
            }
            listOf("Rediscover","On repeat","Playlists").forEachIndexed{i,t->
                label(t,18+i*115,530,87,38,15,if(i==homeTab)paper else muted,false,true){
                    if(i==2)navigate(2) else {homeTab=i;render()}
                }.setBackgroundColor(if(i==homeTab)accent else Color.TRANSPARENT)
            }
            panel(18,570,324,2,accent,r=0)
            cards.forEachIndexed{i,a->row(a,580+62*i){play(a)}}
        }
    }
    private var prefsY=0
    private fun FrameLayout.row(s:Song,y:Int,fn:()->Unit){
        val row=panel(0,y,360,62,paper,r=0)
        row.cover(s,17,8,45)
        row.label(s.title,72,7,187,24,16,if(s==current)accent else ink,true)
        row.label(s.artist,72,30,187,24,14,muted)
        row.label(clock(s.seconds),260,10,52,40,13,muted,false,true)
        row.panel(17,61,326,1,line,r=0)
        row.action(s.title,fn)
        row.label("•••",312,8,42,46,15,ink,true,true){options(s)}
    }
    private fun FrameLayout.rows(list:List<Song>,y:Int,h:Int,id:String,fn:(Song)->Unit):ListView{
        val v=ListView(context)
        v.tag=id;v.divider=null;v.isVerticalScrollBarEnabled=false
        v.adapter=object:BaseAdapter(){
            override fun getCount()=list.size
            override fun getItem(i:Int)=list[i]
            override fun getItemId(i:Int)=i.toLong()
            override fun getView(i:Int,old:View?,parent:ViewGroup):View{
                val row=old as? FrameLayout?:FrameLayout(context).apply{
                    layoutParams=AbsListView.LayoutParams(-1,dp(62))
                    at(ImageView(context).apply{scaleType=ImageView.ScaleType.CENTER_CROP},17,8,45,45)
                    label("",72,7,186,24,16,ink,true)
                    label("",72,30,186,24,14,muted)
                    label("",260,10,50,40,13,muted,false,true)
                    label("•••",312,8,42,46,15,ink,true,true)
                    panel(17,61,326,1,line,r=0)
                }
                val s=list[i]
                art.bind(row.getChildAt(0) as ImageView,s)
                (row.getChildAt(1) as TextView).apply{text=s.title;setTextColor(if(s==current)accent else ink)}
                (row.getChildAt(2) as TextView).text=s.artist
                (row.getChildAt(3) as TextView).text=clock(s.seconds)
                row.getChildAt(4).action("Options for "+s.title){options(s)}
                row.action(s.title){fn(s)}
                return row
            }
        }
        at(v,0,y,360,h.coerceAtLeast(1));visibleList=v
        positions[id]?.let{v.setSelectionFromTop(it.first,it.second)}
        return v
    }
    private fun options(s:Song){
        val choices=listOf(if(s.id in likes)"Remove favourite" else "Favourite","Play next","Add to queue","Add to playlist")
        android.app.AlertDialog.Builder(this).setTitle(s.title).setItems(choices.toTypedArray()){_,which->
            when(which){
                0->like(s)
                1,2->player?.let{p->
                    if(p.mediaItemCount==0){p.setMediaItems(songs.map{it.item});p.prepare()}
                    val old=(0 until p.mediaItemCount).firstOrNull{p.getMediaItemAt(it).mediaId==s.id}
                    val pos=if(which==1)p.currentMediaItemIndex+1 else p.mediaItemCount
                    if(old==null)p.addMediaItem(pos,s.item)
                    else if(old!=p.currentMediaItemIndex)p.moveMediaItem(old,if(old<pos)pos-1 else pos)
                    render()
                }
                else->{
                    val names=lists.toList()
                    android.app.AlertDialog.Builder(this).setItems((names+"＋ Create playlist").toTypedArray()){_,n->
                        if(n==names.size)newList(s) else addTo(names[n],s)
                    }.show()
                }
            }
        }.show()
    }
    private fun addTo(name:String,s:Song){
        val k="list:$name"
        prefs.edit().putStringSet(k,prefs.getStringSet(k,emptySet())!!+s.id).apply()
        toast("Added to $name");render()
    }
    private fun newList(s:Song?=null){
        val field=EditText(this).apply{hint="Name";isSingleLine=true}
        android.app.AlertDialog.Builder(this).setTitle("Create playlist").setView(field)
            .setPositiveButton("Create"){_,_->
                val name=field.text.toString().trim()
                if(name.isNotEmpty()){
                    lists.add(name);prefs.edit().putStringSet("lists",lists.toSet()).apply()
                    if(s!=null)addTo(name,s) else render()
                }
            }.setNegativeButton("Cancel",null).show()
    }
    private fun FrameLayout.library(h:Int){
        val playlist=page==2
        label("‹",12,8,32,44,18,ink,false,true){navigate(0)}
        heading(if(playlist)"Playlists" else "Library",48,10,154,21,ink)
        label("＋ Import",202,8,65,44,13,accent,false,true){refresh();toast("Refreshing local music")}
        label("Tools",264,15,45,32,14,deep,true,true){open("settings")}.background=tile(key,ink)
        icon("Settings",310,9,40){open("settings")}
        val tabs=if(playlist)listOf("Playlists","Favourites","Recently added") else listOf("All songs","Albums","Artists","Album artists")
        if(group !in tabs)group=tabs.first()
        var x=15
        tabs.forEachIndexed{i,t->
            val w=if(playlist)listOf(84,96,140)[i] else listOf(78,74,63,112)[i]
            label(t,x,55,w,41,15,if(t==group)ink else muted,t==group){group=t;render()}
            if(t==group)panel(x,96,w-13,2,accent,r=0)
            x+=w
        }
        panel(15,99,330,1,line,r=0)
        label("Find a song or artist",15,110,242,40,15,muted){
            navigate(4)
        }.apply{background=tile(paper,line);setPadding(dp(11),0,0,0)}
        label("List   ↑≡",265,108,80,44,15,accent,false,true){reverse=!reverse;render()}
        val all=if(reverse)songs.reversed() else songs
        if(group=="Playlists"){
            label("${lists.size} groups",15,153,280,36,13,muted)
            button("＋ Create playlist",15,198,156,46,true){newList()}
            button("Favourites",180,198,165,46,true){group="Favourites";render()}
            if(lists.isEmpty()){
                label("Your first playlist",20,272,320,44,23,ink,true,true)
                label("Start with a name. Add songs as you go.",10,314,340,28,15,muted,false,true)
                button("Create playlist",110,360,140,44,true){newList()}
            }else choices(lists.toList(),250,h-250){open("list:$it")}
        }else if(group in listOf("Artists","Albums","Album artists")){
            val keys=all.map{if(group=="Albums")it.album else it.artist}.distinct()
            label("${keys.size} groups",15,153,320,36,13,muted)
            choices(keys,195,h-195){open("group:$it")}
        }else{
            val items=if(group=="Favourites")all.filter{it.id in likes} else all
            label("${items.size} songs · Added",15,153,200,36,13,muted)
            label("Shuffle",270,153,75,36,14,accent,false,true){
                if(items.isNotEmpty()){val q=items.shuffled();play(q.first(),q)}
            }
            val s=current!!
            val lead=panel(15,196,330,105,key,ink,if(print)0 else 12,true)
            lead.cover(s,10,10,85)
            lead.label(if(running)"PLAYING" else "PAUSED",107,15,149,20,11,deep,true)
            lead.label(s.title.uppercase(),107,36,150,28,20,deep,true)
            lead.label(s.artist,107,63,150,23,13,deep)
            lead.playButton(266,31,43,deep,key)
            rows(items,311,h-311,group){play(it,items)}
            if(items.isNotEmpty()&&h>=420){
                val options=panel(196,h-56,144,44,ink,r=22)
                options.label("▶  Play",0,0,73,44,14,paper,false,true){play(items.first(),items)}
                options.panel(73,10,1,24,muted,r=0)
                options.label("Shuffle",74,0,70,44,14,paper,false,true){
                    val q=items.shuffled();play(q.first(),q)
                }
            }
        }
    }
    private var reverse=false
    private fun FrameLayout.choices(names:List<String>,y:Int,h:Int,fn:(String)->Unit){
        val v=at(ListView(context),15,y,330,max(1,h))
        v.adapter=object:ArrayAdapter<String>(context,android.R.layout.simple_list_item_1,names){
            override fun getView(i:Int,reuse:View?,parent:ViewGroup):View{
                val t=super.getView(i,reuse,parent) as TextView
                t.setTextColor(ink);return t
            }
        }
        v.setOnItemClickListener{_,_,i,_->fn(names[i])}
    }
    private fun FrameLayout.search(h:Int){
        label("‹",14,37,40,52,23,ink,false,true){navigate(0)}
        heading("Search",59,48,226,35)
        icon("Settings",267,48,38){open("settings")}
        label("×",305,44,40,46,24,ink,false,true){navigate(0)}
        val input=at(EditText(context).apply{
            hint="Songs, artists, lyrics…";isSingleLine=true;setText(query);setTextColor(ink);setHintTextColor(muted)
            setPadding(dp(14),0,dp(40),0);background=tile(paper,ink)
            setTextSize(TypedValue.COMPLEX_UNIT_PX,16*scale)
        },16,105,328,56)
        icon("Search",298,112,42){input.requestFocus()}
        var result:ListView?=null
        fun show(){
            result?.let{removeView(it)}
            val items=if(query.isEmpty())songs.sortedBy{counts.getInt(it.id,0)} else songs.filter{
                it.title.contains(query,true)||it.artist.contains(query,true)||it.album.contains(query,true)
            }
            result=rows(items,220,h-220,"search"){play(it)}
        }
        label("DISCOVER",16,172,325,40,18,ink,true)
        input.addTextChangedListener(object:TextWatcher{
            override fun beforeTextChanged(s:CharSequence?,a:Int,b:Int,c:Int){}
            override fun onTextChanged(s:CharSequence?,a:Int,b:Int,c:Int){query=s.toString();show()}
            override fun afterTextChanged(s:Editable?){}
        })
        show()
    }
    private fun FrameLayout.almanac(h:Int){
        label("‹",13,42,35,45,21,ink,false,true){navigate(0)}
        heading("Almanac",55,45,225,29)
        label("Privacy",280,45,68,40,14,ink,false,true){toast("Listening counts stay on this device")}
        val stats=songs.filter{counts.getInt(it.id,0)>0}.sortedByDescending{counts.getInt(it.id,0)}
        label("Dashboard",16,98,96,37,14,paper,false,true).setBackgroundColor(ink)
        label("All time",16,150,300,38,16,muted)
        val box=panel(16,205,328,170,deck,ink)
        stats.firstOrNull()?.let{box.cover(it,165,0,163,170)}
        box.label("HUSH  /  LISTENING",15,12,145,28,12,pale)
        box.label("${stats.sumOf{counts.getInt(it.id,0)}} plays",15,44,149,54,30,pale,true)
        box.label("${stats.size} songs",15,98,149,38,16,pale)
        rows(stats,385,h-385,"stats"){play(it)}
    }
    private fun queuePage(s:Song)=with(root){
        val y=this@MainActivity.safeTop
        panel(0,0,360,y+205,androidx.core.graphics.ColorUtils.blendARGB(paper,ink,.05f),r=0)
        cover(s,18,y+23,80)
        label(s.title,109,y+29,180,30,18,ink,true)
        label(s.artist,109,y+58,180,28,15,muted)
        icon("Like",300,y+39,43,ink,21,s.id in likes){like(s)}
        seek(s,y+112,ink)
        transport(y+149,ink,50)
        panel(158,y+218,44,4,line,r=2)
        label("‹",12,y+224,42,46,24,ink,false,true){close()}
        label("All songs ⌄",60,y+224,220,46,26,ink,false,false,true){close();navigate(1)}
        panel(18,y+270,324,1,line,r=0)
        val q=queue()
        val start=q.indexOf(s).coerceAtLeast(0)
        val upcoming=q.drop(start+1)
        label(if(player?.shuffleModeEnabled==true)"Shuffle ↗" else "Off ↗",18,y+274,70,38,14,accent){shuffle()}
        val played=q.count{counts.getInt(it.id,0)>0}
        label("$played/${q.size} played",99,y+274,146,38,14,muted,false,true)
        val minutes=upcoming.sumOf{it.seconds.toLong()}/60
        label("${minutes/60}h ${minutes%60}m left",240,y+274,105,38,14,muted)
        label("Up next · ${upcoming.size}",18,y+315,139,43,16,if(!past)accent else muted){past=false;render()}
        label("History",161,y+315,100,43,16,if(past)accent else muted){past=true;render()}
        panel(18,y+357,324,1,line,r=0)
        val queueHeight=this@MainActivity.height-y-410
        rows(if(past)q.take(start).reversed() else upcoming,y+360,queueHeight,"q$past"){play(it)}
        val bottom=y+360+queueHeight
        panel(18,bottom,324,1,ink,r=0)
        label("${q.size} tracks",18,bottom,120,46,14,muted)
        label("＋ Add songs",174,bottom,160,46,16,accent,false,true){
            stack.clear();screenName="";navigate(1)
        }
    }
    private var past=false
    private fun FrameLayout.transport(y:Int,c:Int,size:Int){
        icon("Shuffle",20,y+(size-44)/2,44,c){shuffle()}
        icon("Previous",83,y+(size-44)/2,44,c){skip(false)}
        playButton(180-size/2,y,size)
        icon("Next",233,y+(size-44)/2,44,c){skip(true)}
        icon("Repeat",296,y+(size-44)/2,44,c){repeatMode()}
    }
    private fun FrameLayout.seek(s:Song,y:Int,c:Int){
        val seed=s.id.hashCode()%1024
        progress=at(object:View(context){
            private val brush=Paint(Paint.ANTI_ALIAS_FLAG).apply{strokeCap=Paint.Cap.ROUND;strokeWidth=scale*2.4f}
            override fun onDraw(canvas:Canvas){
                val played=(player?.currentPosition?:0)*72f/max(1,s.seconds)/1000f
                for(i in 0..71){
                    val x=(i+.5f)*width/72
                    val half=(height*(.15+.78*abs(sin((i+seed)*.39)*cos(i*.92+seed)))/2).toFloat()
                    brush.color=c;brush.alpha=if(i<played)255 else 65
                    canvas.drawLine(x,height/2f-half,x,height/2f+half,brush)
                }
            }
        },21,y+2,318,28)
        slider=at(SeekBar(context).apply{
            max=max(1,s.seconds*10);progress=((player?.currentPosition?:0)/100).toInt()
            progressTintList=android.content.res.ColorStateList.valueOf(c)
            thumbTintList=progressTintList;alpha=0f
            setOnSeekBarChangeListener(object:SeekBar.OnSeekBarChangeListener{
                override fun onStartTrackingTouch(bar:SeekBar){}
                override fun onProgressChanged(bar:SeekBar,pos:Int,user:Boolean){}
                override fun onStopTrackingTouch(bar:SeekBar){player?.seekTo(bar.progress*100L)}
            })
        },7,y,346,32)
        timerView=label(clock(((player?.currentPosition?:0)/1000).toInt()),22,y+27,80,23,12,c)
        label(clock(s.seconds),299,y+27,48,23,12,c)
    }
    private fun now(s:Song)=with(root){
        val immersive=layout==2
        val c=if(immersive)Color.WHITE else ink
        if(immersive||backdrop!=0){
            val wash=cover(s,0,0,360,this@MainActivity.height,true)
            if(immersive)wash.foreground=GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM,intArrayOf(0x77000000,0x10000000,0xee000000.toInt(),Color.BLACK))
            else{
                wash.alpha=.46f
                panel(0,0,360,this@MainActivity.height,Color.TRANSPARENT,r=0).background=GradientDrawable(
                    GradientDrawable.Orientation.TOP_BOTTOM,intArrayOf(paper,Color.TRANSPARENT,Color.TRANSPARENT,paper,paper))
                if(Build.VERSION.SDK_INT>=31)wash.setRenderEffect(RenderEffect.createBlurEffect(dp(30).toFloat(),dp(30).toFloat(),Shader.TileMode.CLAMP))
            }
        }
        val h=this@MainActivity.height
        label("⌄",21,safeTop+9,44,46,23,c,false,true){close()}
        label("≋ Audio Studio",90,safeTop+9,180,46,19,c,false,true){open("studio")}
        label("•••",292,safeTop+9,51,46,19,c,true,true){options(s)}
        val space=h-355-this@MainActivity.safeTop-60
        val size=min(316,space.coerceAtLeast(1))
        val y=safeTop+60+(space-size)/2+min(25,(space-size)/2)
        if(!immersive){
            if(layout==1){
                val r=(size*.74).roundToInt()
                panel(180+size/2-r,y+(size-r)/2,r,r,Color.rgb(23,23,23),r=r/2)
                panel(180+size/2-r*2/3,y+size/2-r/6,r/3,r/3,accent,r=r/6)
                cover(s,180-size/2,y+(size-r)/2,r,r,true)
            }else{
                if(print)panel(184-size/2,y+4,size,size,accent)
                cover(s,180-size/2,y,size,size,true).foreground=tile(Color.TRANSPARENT,ink,0)
            }
        }
        label(if(print)s.title.uppercase() else s.title,21,h-308,271,49,27,c,true)
        label(s.artist,21,h-266,270,30,17,c)
        icon("Like",293,h-290,44,c,23,s.id in likes){like(s)}
        label("Add lyrics",21,h-236,300,40,18,c,false,false,true){open("lyrics")}
        seek(s,h-185,c);transport(h-131,c,64)
        label("Lyrics",21,h-56,92,48,15,c){open("lyrics")}
        label("Queue",130,h-56,100,48,15,c,false,true){open("queue")}
        label("Settings",286,h-56,73,48,15,c){open("playerPrefs")}
    }
    private fun settings()=with(root){
        label("‹ Back",17,safeTop+12,90,50,15,accent){close()}
        label("Done",284,safeTop+12,64,50,15,ink,false,true){close()}
        heading(if(screenName=="settings")"Settings" else "Now Playing",18,safeTop+68,330,34)
        val body=panel(0,safeTop+128,360,this@MainActivity.height-safeTop-128,paper,r=0).scroll(650)
        with(body){
            val card=panel(18,10,324,133,key,ink,if(print)0 else 14,true)
            card.cover(current!!,209,14,99).rotation=8f
            card.label(listOf("NEO-BRUTALIST","EDITORIAL","HYBRID")[edition],12,12,186,25,12,deep,true)
            card.label(current!!.title,12,37,186,35,21,deep,true)
            card.label(current!!.artist,12,73,186,31,15,deep)
            listOf("Original","Print","Hybrid").forEachIndexed{i,name->
                val value=listOf(1,0,2)[i]
                button(name,18+i*111,160,102,40,edition==value){
                    edition=value;prefs.edit().putInt("edition",edition).apply();render()
                }
            }
            fun choice(title:String,y:Int,names:List<String>,selected:Int,change:(Int)->Unit){
                label(title,18,y,186,63,17,ink,true)
                button(names[selected],205,y+10,135,43){
                    android.app.AlertDialog.Builder(context).setTitle(title).setItems(names.toTypedArray()){_,i->change(i);render()}.show()
                }
                panel(18,y+63,324,1,line,r=0)
            }
            choice("Appearance",218,listOf("Light","Dark","AMOLED"),mode){
                mode=it;prefs.edit().putInt("mode",it).apply();select(current!!)
            }
            choice("Layout",284,listOf("Classic","Vinyl","Immersive"),layout){
                layout=it;prefs.edit().putInt("layout",it).apply()
            }
            choice("Background",350,listOf("Solid","Blurred"),backdrop){
                backdrop=it;prefs.edit().putInt("background",it).apply()
            }
            button("Rescan local music",18,442,324,46){refresh()}
            label("Hush Native  ·  0.1.0",18,512,324,43,14,muted)
        }
    }
    private fun detail()=with(root){
        label("‹",10,safeTop+10,42,44,26,ink,false,true){close()}
        heading(screenName.substringAfter(':'),56,safeTop+12,280,26)
        when(screenName){
            "studio"->{
                label("Playback speed",18,safeTop+90,300,45,19,ink,true)
                listOf(.75f,1f,1.25f,1.5f).forEachIndexed{i,speed->
                    button("$speed×",18+83*i,safeTop+150,73,45,player?.playbackParameters?.speed==speed){
                        player?.setPlaybackSpeed(speed);render()
                    }
                }
            }
            "lyrics"->{
                val k="lyrics:${current!!.id}"
                val input=at(EditText(context).apply{
                    hint="Paste lyrics";setHintTextColor(muted);setTextColor(ink)
                    gravity=Gravity.TOP;setText(prefs.getString(k,""))
                },18,safeTop+80,324,this@MainActivity.height-safeTop-180)
                button("Save",18,this@MainActivity.height-76,324,48,true){
                    prefs.edit().putString(k,input.text.toString()).apply();close()
                }
            }
            else->{
                val name=screenName.substringAfter(':')
                val items=if(screenName.startsWith("list:"))songs.filter{it.id in prefs.getStringSet(screenName,emptySet())!!}
                    else songs.filter{if(group=="Albums")it.album==name else it.artist==name}
                rows(items,safeTop+74,this@MainActivity.height-safeTop-74,screenName){play(it,items)}
            }
        }
    }
}
