from pathlib import Path
import json, math
from PIL import Image, ImageDraw, ImageFont
from docx import Document
from docx.shared import Inches, Pt, Cm, RGBColor
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from pptx import Presentation
from pptx.util import Inches as PI, Pt as PP
from pptx.dml.color import RGBColor as PC
from pptx.enum.shapes import MSO_SHAPE

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT/'deliverables'
AS = OUT/'assets'
NAVY='102E38'; TEAL='117864'; GOLD='D3A954'; INK='243D46'; MUTED='627780'; PALE='EAF3F0'; WHITE='FFFFFF'
FONT='C:/Windows/Fonts/arial.ttf'
BOLD='C:/Windows/Fonts/arialbd.ttf'
def ft(size,b=False): return ImageFont.truetype(BOLD if b else FONT,size)
def diagram(name,boxes,edges,size=(1600,760)):
    im=Image.new('RGB',size,'#F4F8F6'); d=ImageDraw.Draw(im)
    for a,b,label in edges:
        x,y,w,h,*_=boxes[a]; X,Y,W,H,*_=boxes[b]
        start=(x+w/2,y+h/2); end=(X+W/2,Y+H/2)
        dx,dy=end[0]-start[0],end[1]-start[1]
        t=min((w/2)/abs(dx) if dx else 99,(h/2)/abs(dy) if dy else 99)
        u=min((W/2)/abs(dx) if dx else 99,(H/2)/abs(dy) if dy else 99)
        p=(start[0]+dx*t,start[1]+dy*t); q=(end[0]-dx*u,end[1]-dy*u)
        d.line([p,q],fill='#75958C',width=4)
        ang=math.atan2(dy,dx)
        d.polygon([q,(q[0]-17*math.cos(ang-.5),q[1]-17*math.sin(ang-.5)),(q[0]-17*math.cos(ang+.5),q[1]-17*math.sin(ang+.5))],fill='#75958C')
        if label:
            mx,my=(p[0]+q[0])/2,(p[1]+q[1])/2
            bb=d.textbbox((0,0),label,font=ft(22)); tw=bb[2]
            d.rectangle((mx-tw/2-7,my-17,mx+tw/2+7,my+17),fill='#F4F8F6')
            d.text((mx,my),label,font=ft(22),fill='#526B64',anchor='mm')
    for x,y,w,h,title,sub in boxes:
        d.rounded_rectangle((x,y,x+w,y+h),radius=20,fill='#FFFFFF',outline='#B9D3C9',width=3)
        d.rounded_rectangle((x,y,x+9,y+h),radius=4,fill='#117864')
        d.text((x+w/2,y+36),title,font=ft(28,True),fill='#102E38',anchor='mm')
        for i,line in enumerate(sub.split('\n')): d.text((x+w/2,y+78+i*29),line,font=ft(22),fill='#526B64',anchor='mm')
    p=AS/(name+'.png'); im.save(p); return p

arch=diagram('architecture',[
 (45,55,430,160,'WEB / REACT','Theo dõi • Replay • Phân tích\nStore → Repository → API'),
 (45,340,430,170,'MOBILE / EXPO','GPS foreground • AsyncStorage\nOutbox → batch + requestId'),
 (650,185,370,190,'NODE.JS API','Xác thực actor\nKiểm tra quyền • Transaction\nLọc dữ liệu trả về'),
 (1180,50,370,175,'FIREBASE','Authentication + Firestore\nEmulator hiện tại\nChunks GPS + receipts'),
 (1180,390,370,150,'SQLITE','Backend độc lập\nAccounts • Sessions • JSON'),
 (565,560,475,140,'DEMO ĐỘC LẬP','localStorage + GPS mô phỏng\nKhông dùng chung dữ liệu tài khoản')],[(0,2,'HTTP'),(1,2,'HTTP'),(2,3,'Admin SDK'),(2,4,'node:sqlite'),(0,5,'demo')],(1600,740))
erd=diagram('data_model',[
 (60,70,400,150,'USER','id • email • name\npauseLive'),
 (600,70,400,150,'JOURNEY','id • ownerId • status\nsource • points • segments'),
 (1130,70,400,150,'CHUNK (FIRESTORE)','journeyId • index\nTối đa 200 điểm / chunk'),
 (60,440,400,170,'GRANT','ownerId → viewerId\nlive • history • scope\nstatus • expiresAt'),
 (600,440,400,170,'NOTIFICATION','recipientId • ownerId\ntype • read • resolved\ncreatedAt'),
 (1130,440,400,170,'RECEIPT (FIRESTORE)','uid + requestId\ndigest • createdAt\nChống thực thi trùng')],[(0,1,'1 : N'),(1,2,'1 : N'),(0,3,'2 vai trò'),(0,4,'1 : N')])
flow=diagram('permission_flow',[
 (40,200,330,155,'PENDING','Chủ tạo lời mời\nChưa được xem dữ liệu'),
 (620,200,350,155,'ACCEPTED','Người nhận chấp nhận\nĐúng scope + còn hạn'),
 (1200,200,350,155,'REVOKED','Chủ thu hồi / từ chối\nKhông còn truy cập'),
 (620,515,350,150,'HẾT HẠN','now ≥ expiresAt\nTrạng thái suy ra')],[(0,1,'Chấp nhận'),(1,2,'Thu hồi'),(0,3,'Hết hạn'),(1,3,'Hết hạn')])
gps=diagram('offline_flow',[
 (35,180,320,180,'1. LẤY MẪU','expo-location\nKiểm tra tọa độ / accuracy\nGắn segment'),
 (430,180,330,180,'2. LƯU BỀN','AsyncStorage\nTheo project + UID\nGiới hạn 10.000 điểm'),
 (835,180,330,180,'3. GỬI TUẦN TỰ','Niêm phong payload\nGiữ requestId khi retry\nPause / resume / finish'),
 (1240,180,330,180,'4. ACK MÁY CHỦ','Transaction + receipt\nXác nhận thành công\nMới xóa khỏi hàng đợi')],[(0,1,''),(1,2,''),(2,3,'')],(1600,560))

# Crop screenshots only for presentation; originals remain intact.
shots=ROOT/'web/docs/screenshots'
for name in ['firebase-web-live','production-overview','production-replay','production-sharing','production-analytics','production-auth','production-account']:
    p=shots/(name+'.png')
    im=Image.open(p).convert('RGB'); im.crop((0,0,im.width,min(im.height,1000))).save(AS/(name+'.jpg'),quality=92)

doc=Document(); sec=doc.sections[0]
sec.page_height=Cm(29.7); sec.page_width=Cm(21)
sec.top_margin=Cm(2); sec.bottom_margin=Cm(1.8); sec.left_margin=Cm(2.25); sec.right_margin=Cm(1.9)
normal=doc.styles['Normal']; normal.font.name='Arial'; normal.font.size=Pt(10.5); normal.font.color.rgb=RGBColor.from_string(INK)
normal.paragraph_format.space_after=Pt(5); normal.paragraph_format.line_spacing=1.08
doc.styles['Caption'].font.color.rgb=RGBColor.from_string(MUTED)
for hn,size in [('Title',34),('Heading 1',21),('Heading 2',14),('Heading 3',11)]:
    st=doc.styles[hn]; st.font.name='Arial'; st.font.size=Pt(size); st.font.color.rgb=RGBColor.from_string(TEAL if hn!='Title' else NAVY)
    st.paragraph_format.space_before=Pt(12); st.paragraph_format.space_after=Pt(8)
sec.header.paragraphs[0].text='JOURNEYLINK     /     BÁO CÁO PHÂN TÍCH DỰ ÁN'
sec.header.paragraphs[0].style=doc.styles['Caption']
foot=sec.footer.paragraphs[0]; foot.text='Hiện trạng 26/11/2026  •  JourneyLink                                         '
fld=OxmlElement('w:fldSimple'); fld.set(qn('w:instr'),'PAGE'); foot._p.append(fld)
def p(t,style=None): return doc.add_paragraph(t,style)
def h(t,l=2): return doc.add_heading(t,l)
def table(headers,rows,widths=None):
    t=doc.add_table(rows=1, cols=len(headers)); t.style='Table Grid'
    for c,v in zip(t.rows[0].cells,headers): c.text=v
    for row in rows:
        for c,v in zip(t.add_row().cells,row): c.text=str(v)
    for row in t.rows:
        for c in row.cells:
            for para in c.paragraphs:
                para.paragraph_format.space_after=Pt(3)
                para.paragraph_format.space_before=Pt(2)
                para.paragraph_format.line_spacing=1.03
                for r in para.runs: r.font.size=Pt(9)
    for idx,row in enumerate(t.rows):
        if idx:
            for cell in row.cells:
                sh=OxmlElement('w:shd'); sh.set(qn('w:fill'),PALE if idx%2 else WHITE); cell._tc.get_or_add_tcPr().append(sh)
    for cell in t.rows[0].cells:
        sh=OxmlElement('w:shd'); sh.set(qn('w:fill'),TEAL); cell._tc.get_or_add_tcPr().append(sh)
        for r in cell.paragraphs[0].runs: r.font.bold=True; r.font.color.rgb=RGBColor(255,255,255)
    for row in t.rows:
        trPr=row._tr.get_or_add_trPr(); trPr.append(OxmlElement('w:cantSplit'))
    t.rows[0]._tr.get_or_add_trPr().append(OxmlElement('w:tblHeader'))
    return t
def pic(path,cap,width=6.45):
    doc.add_picture(str(path),width=Inches(width)); p(cap,'Caption')
def chapter(title):
    titlep=h(title,1); titlep.paragraph_format.page_break_before=True

p('BÁO CÁO DỰ ÁN  /  2026','Subtitle')
doc.add_heading('JOURNEYLINK',0)
h('Hệ thống giám sát, lưu trữ\nvà chia sẻ hành trình GPS',1)
p('BÁO CÁO PHÂN TÍCH TOÀN DIỆN\nHiện trạng thực hiện đến ngày 26/11/2026','Subtitle')
pic(arch,'Web để quan sát và quản lý. Mobile để thu GPS. Máy chủ kiểm soát quyền.',6.45)
p('Phạm vi: Web React • Mobile React Native / Expo • Node.js API • SQLite • Firebase Emulator')
p('Cơ sở lập báo cáo: mã nguồn trong workspace, tài liệu kỹ thuật, ảnh giao diện và kết quả kiểm thử. Không có thông tin tác giả, lớp, giảng viên hoặc phân công nhóm trong hồ sơ được cung cấp; báo cáo không tự suy đoán các thông tin này.')
p('Phiên bản tài liệu 1.0  |  Ngôn ngữ: Tiếng Việt  |  Múi giờ nghiệp vụ: UTC+7','Caption')

chapter('Tóm tắt điều hành')
p('JourneyLink là MVP phục vụ theo dõi vị trí và quản lý quyền chia sẻ hành trình GPS. Hệ thống đã phát triển từ bản Web mô phỏng sang hai ứng dụng tách biệt: Web giám sát, quản lý và phân tích; Mobile React Native thu nhận GPS khi ứng dụng ở foreground, lưu đệm khi mất mạng và đồng bộ qua API. Backend hỗ trợ tài khoản SQLite độc lập và luồng Firebase Authentication/Firestore dùng chung cho Web–Mobile trong môi trường Emulator.')
p('Giá trị nổi bật nằm ở mô hình quyền có hướng, sự tách biệt giữa vị trí hiện tại, tuyến của chuyến đang chạy và lịch sử, cùng cơ chế thu hồi/hết hạn được kiểm tra ở máy chủ. Chủ hành trình biết mình đã chia sẻ gì; người nhận chỉ nhận dữ liệu đúng phạm vi. Replay và analytics sử dụng cùng lớp nghiệp vụ để duy trì tính nhất quán.')
table(['Khía cạnh','Kết luận hiện trạng'],[
 ('Sản phẩm','Đã có Web và Mobile demo; tài khoản, hành trình, chia sẻ, replay Web, thống kê, thông báo thử nghiệm.'),
 ('Kiến trúc','Ba chế độ dữ liệu độc lập: localStorage demo, Node/SQLite, Firebase Emulator. Mobile dùng Firebase qua API.'),
 ('Chất lượng','Đã chạy lại logic/API 20/20, Mobile 5/5 và build Web. Kết quả E2E, Firebase, smoke, Android được ghi tại chương kiểm thử.'),
 ('Giới hạn','Chưa kiểm chứng cảm biến điện thoại thực tế, GPS nền, triển khai cloud/HTTPS, tải lớn hoặc ứng dụng phát hành.'),
 ('Đánh giá','Phù hợp trình diễn và bảo vệ MVP; chưa đủ bằng chứng để kết luận sẵn sàng vận hành production.')])
h('Cách đọc và giới hạn bằng chứng')
p('Báo cáo ưu tiên mã nguồn hiện tại và các mục cập nhật mới nhất. Một số tài liệu ANALYSIS.md, ARCHITECTURE.md, REAL-ACCOUNTS.md giữ nội dung lịch sử như “chưa có backend/Mobile”; các nhận định đó không được dùng để mô tả hiện trạng. Ảnh giao diện có sẵn là bằng chứng minh họa của phiên phát triển, không phải ảnh chụp cảm biến Mobile trong lần lập báo cáo này. Số bài kiểm thử không phải tỷ lệ hoàn thành yêu cầu hay độ bao phủ mã.')

chapter('Mục lục')
for s in ['1. Bối cảnh, mục tiêu và phạm vi','2. Khảo sát hiện trạng và tiến trình thực hiện','3. Yêu cầu và mô hình nghiệp vụ','4. Kiến trúc hệ thống và công nghệ','5. Mô hình dữ liệu và giao tiếp API','6. Thu nhận GPS, đồng bộ và thuật toán','7. Giao diện và trải nghiệm sử dụng','8. Xác thực, phân quyền và quyền riêng tư','9. Kiểm thử và đánh giá kết quả','10. Hạn chế, rủi ro và lộ trình hoàn thiện','11. Hướng dẫn vận hành và kịch bản bảo vệ','12. Kết luận và tài liệu tham chiếu']:
    p(s)
p('Các chương được phân trang riêng. Bản PDF đi kèm, nếu xuất thành công, giữ nguyên bố cục để xem nhanh. Tên đường dẫn trong báo cáo được tính từ thư mục gốc dự án.','Caption')

chapter('1. Bối cảnh, mục tiêu và phạm vi')
h('1.1. Bài toán')
p('Nhu cầu theo dõi người thân hoặc chia sẻ một chuyến đi đòi hỏi đồng thời tính cập nhật, khả năng xem lại và kiểm soát dữ liệu cá nhân. Chia sẻ toàn bộ tuyến khi người dùng chỉ muốn cho biết vị trí hiện tại có thể làm lộ điểm đến và lịch sử di chuyển. Vì vậy, JourneyLink tổ chức bài toán quanh quyền được cấp giữa từng chủ sở hữu và từng người nhận.')
h('1.2. Mục tiêu cụ thể')
for x in ['Ghi hành trình GPS từ Mobile, lưu qua tạm mất mạng và gửi theo thứ tự.', 'Hiển thị vị trí/tuyến được cấp quyền trên Web, kèm độ mới của mẫu GPS.', 'Lưu lịch sử, tìm kiếm, lọc, phát lại theo thời gian và xuất dữ liệu được phép.', 'Quản lý lời mời, chấp nhận, thời hạn và thu hồi; không tự cấp lịch sử từ quyền live.', 'Tổng hợp quãng đường, thời lượng, dừng và khoảng không ghi trên cùng dữ liệu nguồn.']: p(x,'List Bullet')
h('1.3. Phạm vi đã thực hiện và chưa thực hiện')
table(['Đã có trong mã nguồn','Chưa có hoặc chưa được chứng minh'],[
 ('Web React, Leaflet, 7 khu vực chức năng; demo và tài khoản','Chưa triển khai dịch vụ công khai Internet.'),
 ('Mobile Expo: ghi GPS foreground, theo dõi, lịch sử, chia sẻ, thông báo','Chưa kiểm thử cảm biến trên điện thoại thật; chưa GPS nền.'),
 ('SQLite session và Firebase Auth/Firestore Emulator','Chưa triển khai Firebase cloud; chưa xác minh quy mô production.'),
 ('Outbox bền vững, retry, receipts, segment pause/resume','Chưa thử nghiệm mất mạng kéo dài thực địa, pin và giới hạn nền hệ điều hành.'),
 ('SOS in-app thử nghiệm','Chưa có FCM, SMS, cứu hộ tự động hoặc cam kết chuyển phát.')])
h('1.4. Tiêu chí đánh giá')
p('Tiêu chí nội bộ gồm: build được; dữ liệu không vượt phạm vi quyền; lời mời có hiệu lực đúng chiều; thu hồi chặn API; ghi và kết thúc chuyến không tạo trùng khi retry; replay không nối qua khoảng ngừng ghi; analytics nhất quán; giao diện sử dụng được ở kích thước nhỏ. Không có rubric chính thức, hạn nộp hoặc chỉ tiêu tải trong workspace để đối chiếu nghiệm thu học phần.')

chapter('2. Khảo sát hiện trạng và tiến trình thực hiện')
h('2.1. Cấu trúc dự án hiện tại')
table(['Thư mục / tệp','Vai trò'],[
 ('web/src/','React pages, components, Store, domain và repository/service.'),
 ('web/server/','API HTTP, nghiệp vụ dùng chung, SQLite và adapter Firebase.'),
 ('web/tests/','Node tests, Playwright E2E, Firebase integration và production smoke.'),
 ('web/docs/','Phân tích, hướng dẫn, nhật ký kiểm thử và ảnh giao diện.'),
 ('mobile/App.js; mobile/src/','UI React Native, Firebase client và RecorderOutbox.'),
 ('mobile/tests/','Kiểm thử offline, ACK, restart, storage failure, concurrency.'),
 ('firebase/; firebase*.json','Firestore Rules, cấu hình Emulator và snapshot dùng chung.'),
 ('package.json gốc','Chuyển tiếp lệnh; Web/Mobile có package, lockfile, dependency riêng.')])
h('2.2. Các mốc phát triển có bằng chứng')
table(['Mốc','Kết quả'],[
 ('12/11/2026 – bản Web demo','Mô phỏng GPS, bản đồ, lịch sử/replay, quyền chia sẻ, thống kê và responsive.'),
 ('Mở rộng tuyến và phạm vi quyền','Geometry bám đường, migration dữ liệu mẫu, chia sẻ chọn chuyến, phân biệt vị trí với tuyến live.'),
 ('26/11/2026 – backend tài khoản','Node.js/SQLite, session, API nhận GPS, lọc snapshot theo actor, export kiểm tra quyền.'),
 ('26/11/2026 – Web–Mobile/Firebase','React Native Expo, Firebase Auth/Firestore Emulator, outbox offline, segment pause và receipts.'),
 ('26/11/2026 – tách cấu trúc','Web và Mobile tách thư mục, giữ dữ liệu SQLite/Firebase, lệnh gốc chuyển tiếp.')])
p('Các mốc tổng hợp từ TEST-RESULTS.md và README. Workspace không có metadata Git để xác minh commit, tác giả, thời gian công hoặc lịch sử thay đổi đầy đủ. Không suy ra tiến độ phần trăm hay đóng góp cá nhân từ số lượng tệp.')
h('2.3. Điểm mạnh và nợ kỹ thuật')
p('Tách domain khỏi giao diện và dùng chung business logic giữa backend giúp hạn chế sai lệch quyền. Tuy nhiên, Mobile còn tập trung nhiều UI/điều phối trong App.js; SQLite dùng snapshot JSON chung; Firestore đọc collection theo snapshot toàn cục. Đây là lựa chọn phù hợp tải demo nhưng cần tái cấu trúc trước khi dữ liệu GPS và số người dùng tăng.')

chapter('3. Yêu cầu và mô hình nghiệp vụ')
h('3.1. Tác nhân và ca sử dụng')
table(['Tác nhân','Ca sử dụng'],[
 ('Chủ hành trình','Đăng nhập; bắt đầu/tạm dừng/tiếp tục/kết thúc ghi trên Mobile; chia sẻ vị trí, tuyến hoặc lịch sử; thu hồi.'),
 ('Người nhận','Tìm lời mời; chấp nhận/từ chối; theo dõi và xem lại trong scope; đọc/xử lý thông báo.'),
 ('Web','Quan sát, lọc và phân tích; không gọi GPS trình duyệt, không điều khiển ghi chuyến.'),
 ('Backend','Xác định actor, kiểm tra quyền, validate GPS, transaction, projection và xuất JSON.')])
h('3.2. Ba lớp chia sẻ')
table(['Phạm vi','Dữ liệu được phép','Quy tắc'],[
 ('Vị trí trực tiếp','Vị trí hiện tại và trạng thái cập nhật','Không đồng nghĩa được nhận tên chuyến, điểm đến hoặc toàn bộ tuyến.'),
 ('Tuyến chuyến hiện tại','Phần tuyến đã ghi của liveJourneyIds được cấp','Gắn đúng ID chuyến; không tự cấp chuyến tương lai.'),
 ('Lịch sử','Một/nhiều chuyến hoàn thành, hoặc toàn bộ lịch sử','Cần quyền history; scope toàn bộ có thể bao gồm các chuyến hoàn thành sau này.')])
pic(flow,'Hình 3.1. Vòng đời lời mời; hết hạn được suy ra từ thời gian.')
h('3.3. Bất biến nghiệp vụ')
for s in ['Quyền có hướng owner → viewer; quyền chiều ngược lại hoàn toàn độc lập.', 'Pending, revoked hoặc hết hạn không cấp quyền xem; expiresAt ≤ now là không còn hiệu lực.', 'Chủ không tự chấp nhận lời mời thay người nhận; người nhận không tự mở rộng quyền.', 'Pause chia sẻ live khác pause ghi GPS: thao tác đầu giới hạn người xem, thao tác sau ngừng lấy mẫu.', 'Live không tự chuyển thành history khi chuyến kết thúc; export kiểm tra lại quyền ở máy chủ.', 'Một tài khoản có tối đa một chuyến đang diễn ra; kết thúc cần ít nhất hai mẫu GPS.']: p(s,'List Bullet')
h('3.4. Yêu cầu phi chức năng')
p('Tính đúng đắn và quyền riêng tư được ưu tiên trước tính năng mở rộng. Lưu bền phải hoàn tất trước thông báo thành công; offline cần giữ thứ tự sự kiện; giao diện phải có loading/error/empty state. Polling hiện tại phục vụ gần thời gian thực cho demo, chưa có SLA độ trễ. Responsive và hỗ trợ bàn phím đã được chú ý, nhưng chưa có kiểm toán WCAG hoặc thử nghiệm screen reader đầy đủ.')

chapter('4. Kiến trúc hệ thống và công nghệ')
pic(arch,'Hình 4.1. Kiến trúc hiện trạng; SQLite và Firebase là hai backend dữ liệu độc lập.')
h('4.1. Luồng xử lý')
p('Trên Web, App định tuyến theo hash, pages/components đọc Store qua React Context/Hooks. Store và services chọn adapter tương ứng demo, SQLite hoặc Firebase. Domain tập trung các hàm quyền, snapshot live, metrics, replay và thống kê. Giao diện bản đồ dùng Leaflet và nền OpenStreetMap.')
p('Trên Mobile, expo-location cấp mẫu vị trí cho RecorderOutbox; AsyncStorage lưu dữ liệu theo namespace và UID. API nhận lệnh có token Firebase, xử lý bằng business.mjs rồi ghi Firestore trong transaction. Web nhận snapshot đã lọc quyền qua API; client không truy cập dữ liệu Firestore trực tiếp.')
h('4.2. Công nghệ khai báo trong package')
table(['Lớp','Công nghệ','Vai trò'],[
 ('Web','React ^19.1; Vite ^6.3; Leaflet ^1.9.4','UI, build, bản đồ; Vite cài thực tế trong lần build là 6.4.6.'),
 ('Mobile','Expo ~58.0.26; React Native 0.88.1; React 19.3.0','Ứng dụng Android qua Expo Go, bản đồ native, lifecycle.'),
 ('Thiết bị','expo-location; AsyncStorage 2.2.0','GPS foreground và hàng đợi bền vững.'),
 ('Dữ liệu','Node >=24.13; node:sqlite; Firebase JS 13.4; Admin ^14.5.1','HTTP API, tài khoản, lưu trữ, token.'),
 ('Kiểm thử','Node test runner; Playwright ^1.56; Rules unit testing','Logic/API, E2E Chromium và Emulator.')])
p('Các số phiên bản trên mô tả package hiện có, không phải nhận định về phiên bản mới nhất ngoài thị trường. Java 21+ là yêu cầu vận hành Emulator theo README.')
h('4.3. Đánh đổi kiến trúc')
p('Ba adapter giúp trình diễn offline ở chế độ mẫu và tăng dần độ thực của hệ thống. Đổi lại, người vận hành phải chọn đúng chế độ, origin và tài khoản. Hai backend không tự đồng bộ dù dùng cùng email. Polling đơn giản để triển khai và kiểm thử, nhưng tạo lưu lượng định kỳ; snapshot toàn cục và revision dùng chung có thể gây tranh chấp khi tải tăng.')

chapter('5. Mô hình dữ liệu và giao tiếp API')
pic(erd,'Hình 5.1. Mô hình logic; chunk và receipt là chi tiết lưu trữ Firebase.')
h('5.1. Các thực thể cốt lõi')
table(['Thực thể','Thông tin và ràng buộc'],[
 ('User','id, name, email, circle, pauseLive; nhãn circle không tương đương quản trị nhóm đầy đủ.'),
 ('Journey','ownerId, status, source, startedAt/endedAt, points, stops; source phân biệt sample/simulated/device.'),
 ('GPS point','lat, lng, timestamp, accuracy và segment; timestamp tăng và tọa độ trong miền hợp lệ.'),
 ('Grant','ownerId/viewerId, live/history, liveJourneyIds/journeyIds, kind, status, expiresAt.'),
 ('Notification','recipientId, ownerId, type, createdAt, read, resolved; trạng thái đã lưu không chứng minh đã đọc.'),
 ('Receipt','uid + requestId, digest và createdAt; cùng ID nhưng payload khác bị từ chối.')])
h('5.2. Lưu trữ và tính nhất quán')
p('Demo sử dụng localStorage journeylink.demo.v1. SQLite có bảng accounts, sessions và application; application lưu JSON trong một dòng và cập nhật transaction với revision nghiệp vụ. Mật khẩu băm scrypt có salt riêng; token phiên lưu dạng hash. Firebase lưu metadata hành trình tách khỏi GPS chunks tối đa 200 điểm; receipts ghi trong cùng transaction với dữ liệu nghiệp vụ để tránh lặp khi mất ACK.')
p('Timestamp dùng Unix milliseconds; ngày và giờ hiển thị theo Asia/Ho_Chi_Minh. Dữ liệu mẫu có migration geometry và kiểm tra schema để không tùy tiện ghi đè dữ liệu thiết bị. Firebase snapshot demo được export/import khi dừng và khởi động đúng quy trình; thao tác tắt cưỡng bức không bảo đảm snapshot mới nhất.')
h('5.3. Hợp đồng API hiện tại')
table(['Nhóm','SQLite','Firebase'],[
 ('Xác thực','POST /api/auth/register, login, logout','Firebase Auth SDK; API xác minh Bearer ID token.'),
 ('Cấu hình / hồ sơ','GET /api/state','GET /api/firebase/config; POST /api/firebase/profile.'),
 ('Snapshot','GET /api/state','GET /api/firebase/state.'),
 ('Tra cứu người nhận','GET /api/contacts?email=','GET /api/firebase/contacts?email=.'),
 ('Lệnh nghiệp vụ','POST /api/commands','POST /api/firebase/commands.'),
 ('Xuất hành trình','GET /api/journeys/:id/export','GET /api/firebase/journeys/:id/export.')])
p('Các lệnh chính gồm profile, invite, grant, notification, sos, journey-start, journey-points, journey-pause, journey-resume và journey-finish. Actor lấy từ session hoặc token; không dùng ownerId do client tự khai để quyết định quyền. Snapshot được projection trước khi gửi về, thay vì chỉ giấu bằng giao diện.')

chapter('6. Thu nhận GPS, đồng bộ và thuật toán')
pic(gps,'Hình 6.1. Dòng dữ liệu GPS và nguyên tắc chỉ xóa sau ACK.')
h('6.1. Thu nhận và lifecycle')
p('Mobile đăng ký watchPositionAsync với độ chính xác High, timeInterval khoảng 5 giây và distanceInterval bằng 0. Nhịp thực tế phụ thuộc thiết bị/hệ điều hành; không cam kết đúng 5 giây. Bộ điều phối Mobile đồng bộ khoảng 4 giây, Web tài khoản khoảng 2 giây. Đây là các nhịp cấu hình, không phải phép đo độ trễ đầu cuối.')
p('Expo Go chỉ ghi foreground. Khi ứng dụng ra nền, quá trình ghi được tạm dừng và giữ chuyến; khi trở lại, người dùng bấm tiếp tục. Outbox khôi phục chuyến đang recording thành paused sau restart, không tự bật GPS. Tạo chuyến mới cần kết nối để server cấp ID; sau đó có thể xếp hàng điểm, pause/resume/finish khi offline. Đăng xuất bị chặn khi còn chuyến chưa kết thúc hoặc chưa đồng bộ.')
h('6.2. Chống mất và trùng dữ liệu')
p('RecorderOutbox sao chép trạng thái, ghi AsyncStorage thành công rồi mới áp dụng trạng thái mới. Chuỗi thao tác và cờ flushing ngăn ghi đè giữa mẫu mới và lần gửi đang chạy. Điểm được gom tối đa 100 trong một sự kiện; sự kiện đang gửi được sealed để retry giữ nguyên requestId và payload. Server đối chiếu digest receipt, xử lý transaction; client chỉ loại sự kiện sau response thành công. Giới hạn hàng đợi là 10.000 điểm, không phải khả năng offline vô hạn.')
h('6.3. Quãng đường, thời lượng và replay')
table(['Chỉ số / thuật toán','Cách tính hiện tại','Giới hạn'],[
 ('Quãng đường','Tổng Haversine từng cặp liên tiếp cùng segment; R = 6.371 km.','Đường nối mẫu; chưa lọc nhiễu GPS thực địa.'),
 ('Thời lượng','Timestamp cuối trừ timestamp đầu.','Phân biệt thời gian dừng và không ghi; phụ thuộc timestamp nguồn.'),
 ('Tốc độ trung bình','Quãng đường / toàn bộ thời lượng giờ.','Bao gồm cả dừng và khoảng không ghi; cần diễn giải đúng chỉ số.'),
 ('Dừng','Cộng dt nếu tốc độ giữa mẫu < 0,5 km/h.','Ngưỡng đơn giản; dễ chịu ảnh hưởng nhiễu.'),
 ('Khoảng không ghi','Hai mẫu kề nhau khác segment: không cộng khoảng cách, cộng unrecordedSeconds.','Không suy đoán tuyến đã đi qua khi không có mẫu.'),
 ('Replay','Nội suy theo timestamp trong cùng segment, giữ trạng thái dừng, clamp đầu/cuối.','Không nội suy một tuyến giả qua gap.'),
 ('Analytics','Chỉ completed có quyền history; nhóm ngày UTC+7, điền ngày 0 và so kỳ liền trước.','Không đại diện dữ liệu toàn hệ thống nếu quyền người xem bị giới hạn.')])
h('6.4. Geometry mẫu và dữ liệu thiết bị')
p('Ba tuyến mẫu Hà Nội dùng geometry OSRM/OpenStreetMap đã đóng gói trong road-routes.json, giữ các đỉnh góc rẽ và chia đoạn tối đa 12 m. Đây là dữ liệu mô phỏng bám đường, không chứng minh GPS thiết bị đã được map matching. Dữ liệu device hiện nối các mẫu thực nhận. Accuracy > 1.000 m bị loại; ngưỡng này chỉ là kiểm tra đầu vào cơ bản, chưa đủ bảo đảm chất lượng đường đi.')

chapter('7. Giao diện và trải nghiệm sử dụng')
h('7.1. Tổ chức thông tin')
p('Web gồm Tổng quan, Theo dõi trực tiếp, Lịch sử, Vòng kết nối, Phân tích, Thông báo và Cài đặt/quyền riêng tư. Sidebar desktop và menu trên màn hình nhỏ giữ cùng cấu trúc. Bản đồ kết hợp danh sách người, trạng thái cập nhật và tóm tắt chuyến để cung cấp ngữ cảnh. Mobile có các tab ghi GPS, theo dõi, lịch sử, chia sẻ và thông báo.')
pic(AS/'firebase-web-live.jpg','Hình 7.1. Web Firebase theo dõi vị trí/tuyến từ nguồn Mobile giả lập. Ảnh có sẵn trong hồ sơ dự án.')
h('7.2. Phản hồi và khả năng sử dụng')
p('Giao diện có trạng thái đang tải, lỗi lưu, rỗng và lỗi tile bản đồ. Nhãn quyền phân biệt cấp đi/nhận vào và vị trí/tuyến/lịch sử. Các thao tác có label, focus-visible, skip link; popup marker dùng textContent để không đưa tên người dùng vào HTML chưa escape. Chưa có khảo sát người dùng, số liệu SUS, tỷ lệ hoàn thành nhiệm vụ hay kiểm toán accessibility đầy đủ để khẳng định mức độ dễ dùng định lượng.')

imageheading=h('7.3. Replay và thống kê',2); imageheading.paragraph_format.page_break_before=True
pic(AS/'production-replay.jpg','Hình 7.2. Lịch sử và replay Web; ảnh cắt phần đầu từ ảnh production lưu trong dự án.',5.65)
pic(AS/'production-analytics.jpg','Hình 7.3. Phân tích hành trình từ cùng bộ dữ liệu và quyền người xem.',5.65)
p('Các ảnh trên minh họa giao diện đã thực hiện. Dữ liệu hiển thị trong ảnh là dữ liệu của phiên chụp, không được dùng làm KPI vận hành hoặc kết quả thử cảm biến.')

chapter('8. Xác thực, phân quyền và quyền riêng tư')
h('8.1. Hai cơ chế xác thực')
p('Backend SQLite dùng email/mật khẩu băm scrypt, session cookie HttpOnly/SameSite=Strict và thời hạn phiên 7 ngày; SECURE_COOKIES phải được cấu hình khi phục vụ HTTPS. Firebase sử dụng Authentication và ID token; API xác minh token qua Admin SDK. Mobile dùng persistence AsyncStorage theo tích hợp Firebase Auth, không tự lưu mật khẩu người dùng nhập vào outbox.')
h('8.2. Kiểm soát tại máy chủ')
p('projectState chỉ trả hành trình đã hoàn thành có quyền history, hoặc snapshot live đã lọc. Quyền vị trí đơn thuần không trả tuyến/điểm đến của chuyến. Mọi command kiểm tra actor, owner, viewer, scope và thời hạn; export kiểm tra lại quyền tại lúc tải. Firestore Rules deny-all cho client, nên đường truy cập dữ liệu nghiệp vụ đi qua API. Admin SDK có quyền vượt Rules: tính đúng đắn business.mjs vẫn là hàng rào quan trọng.')
table(['Tình huống','Cơ chế đã thực hiện'],[
 ('Giả mạo actor / tăng quyền','Actor từ session/token; giới hạn trường patch; owner/viewer có quyền thao tác khác nhau.'),
 ('Xem trước lời mời','Pending không được nhận metadata và tuyến lịch sử riêng tư.'),
 ('Thu hồi khi đang mở trang','API chặn ngay; UI cập nhật theo polling khoảng 2 giây khi mạng bình thường.'),
 ('Gửi lại batch / mất ACK','requestId + digest + receipt trong transaction Firebase.'),
 ('GPS không hợp lệ','Kiểm tra kiểu số, miền lat/lng, timestamp tăng, accuracy và batch.'),
 ('Xung đột ghi','Revision và transaction; client tải lại/thử lại theo cơ chế adapter.'),
 ('Gọi Firestore trực tiếp','Rules deny-all; kiểm thử chủ động truy cập bị từ chối.')])
h('8.3. Giới hạn của thu hồi và dữ liệu nhạy cảm')
p('Thu hồi ngăn những lần truy cập tiếp theo; không thể tự xóa bản JSON hoặc ảnh mà người nhận đã tải khi còn quyền. Cần diễn giải điều này trong trải nghiệm chia sẻ. Hồ sơ hiện chưa chứng minh chính sách retention, xóa tài khoản toàn diện, audit log bất biến hoặc quy trình xử lý sự cố. Không kết luận tuân thủ pháp lý hay bảo mật production từ các kiểm thử chức năng hiện có.')

chapter('9. Kiểm thử và đánh giá kết quả')
h('9.1. Phương pháp và nguồn bằng chứng')
p('Đợt lập báo cáo chạy kiểm tra trên workspace hiện tại, không dùng lại kết quả cũ như kết quả mới. Node tests và API dùng dữ liệu kiểm thử riêng; Playwright dùng môi trường cổng 5176/5177; Firebase test dùng project demo-journeylink-test và Emulator riêng 9098/8086. Production smoke dùng database in-memory. Không đặt lại tài khoản hoặc dữ liệu demo đang vận hành.')
statusfile=OUT/'verification.json'
status=json.loads(statusfile.read_text('utf-8')) if statusfile.exists() else {}
table(['Lệnh / phạm vi','Kết quả','Nguồn'],[
 ('npm.cmd test','20/20 đạt; 0 lỗi, 0 bỏ qua','Chạy lại khi lập báo cáo.'),
 ('npm.cmd run test:mobile','5/5 đạt; 0 lỗi, 0 bỏ qua','Chạy lại; kiểm tra outbox, không phải cảm biến.'),
 ('npm.cmd run build','Thành công; 1.619 modules','Chạy lại; Vite 6.4.6.'),
 ('npm.cmd run test:production','PASS; 14 màn hình; 0 pageerror','Chạy lại; demo + tài khoản SQLite.'),
 ('npm.cmd run test:e2e',status.get('e2e','27/27 đạt theo nhật ký hiện có'),'verification.json ghi nguồn xác nhận.'),
 ('npm.cmd run test:firebase',status.get('firebase','Đạt theo TEST-RESULTS.md'),'Auth/Firestore/Rules/API + Chromium; xem verification.json.'),
 ('npm.cmd run build:mobile',status.get('android','Bundle thành công theo TEST-RESULTS.md'),'Bundle Android; không thay thế chạy thiết bị.')])
h('9.2. Độ sâu các kiểm thử')
p('20 bài logic/API kiểm tra mô hình quyền, migration, geometry, replay, UTC+7, aggregate, freshness, lifecycle và SQLite persistence. 5 bài Mobile kiểm tra mất ACK/restart, thứ tự pause/resume/finish, lỗi lưu trữ, concurrency và tách tài khoản. E2E bao phủ điều hướng, thao tác, quyền hai phía và bố cục nhiều kích thước. Firebase integration kiểm tra token, transaction, receipt, segment, SOS, thu hồi, Rules và Web Chromium với GPS giả lập.')
h('9.3. Build và hiệu năng: dữ liệu có thể kết luận')
p('Build Web hiện tạo chunk chính 485,39 kB, gzip 146,66 kB; CSS 48,43 kB, gzip 13,99 kB, cùng các chunk lazy-load Firebase/Auth. Đây là kích thước artifact tại lần build, không phải thời gian tải hay mức sử dụng RAM. Chưa có phép đo p95/p99 độ trễ, tải đồng thời, chi phí Firestore, pin, FPS hoặc tỷ lệ mất mẫu trên thiết bị thật.')
h('9.4. Ma trận truy vết yêu cầu – hiện thực – kiểm chứng')
table(['Yêu cầu','Thành phần','Bằng chứng'],[
 ('Tách vị trí và tuyến','domain.js; business.mjs; pages','Domain/API, live-sharing E2E, Firebase integration.'),
 ('Mời/nhận/thu hồi theo scope','historySharing.js; business.mjs','API, history-sharing E2E, export sau thu hồi.'),
 ('Ghi offline an toàn','mobile/src/outbox.js','5 bài outbox; receipts trong Firebase test.'),
 ('Không nối qua pause gap','segment; metrics/replay','Domain gap + Firebase pause/resume.'),
 ('Lưu bền tài khoản/chuyến','server/app.mjs; firebase.mjs','SQLite restart; transaction; snapshot hướng dẫn.'),
 ('Responsive / điều hướng','App.jsx; styles.css','Playwright 320 px đến desktop.'),
 ('GPS thật ngoài thực địa','expo-location trong Mobile','Đã có tích hợp mã; chưa có kiểm chứng cảm biến.')])
p('Không gộp số 20 + 5 + 27 thành độ bao phủ. Các tầng có thể kiểm tra trùng một quy tắc, và bài tích hợp Firebase chứa nhiều assertion trong một test. Chất lượng cần đánh giá theo rủi ro và trường hợp biên, không chỉ số lượng bài.')

chapter('10. Hạn chế, rủi ro và lộ trình hoàn thiện')
h('10.1. Rủi ro còn mở')
table(['Rủi ro','Mức ưu tiên nội bộ','Hướng xử lý đề xuất'],[
 ('Chưa chạy cảm biến điện thoại thực','Cao','Thử foreground, màn hình khóa, nền, kill/restart, mất mạng và GPS yếu trên thiết bị.'),
 ('Snapshot toàn cục / revision chung','Cao','Query theo actor, phân trang; chia vùng transaction, tránh tải lại toàn collection.'),
 ('GPS nhiễu và pin','Cao','Đo accuracy, độ lệch tuyến, pin theo phiên; lọc outlier và cấu hình lấy mẫu.'),
 ('Triển khai Internet chưa kiểm chứng','Cao','Cloud staging, HTTPS, secrets, origin/cookie, backup/restore, giám sát.'),
 ('Receipts và GPS tăng không giới hạn','Trung bình–cao','Retention/TTL có kiểm soát, phân tầng lưu trữ và ngân sách chi phí.'),
 ('SOS dễ bị hiểu là cứu hộ','Cao','Giữ nhãn thử nghiệm; thiết kế delivery/ACK độc lập nếu mở rộng.'),
 ('Nợ tài liệu và App.js lớn','Trung bình','Hợp nhất tài liệu hiện trạng; tách module Mobile theo chức năng.')])
h('10.2. Lộ trình theo điều kiện hoàn thành')
table(['Giai đoạn đề xuất','Công việc','Điều kiện kết thúc'],[
 ('A. Xác nhận thực địa','Android thật; GPS/pause/restart/offline; đo độ trễ và pin.','Có biên bản thiết bị/OS, log mẫu, dữ liệu trước-sau và lỗi tái hiện.'),
 ('B. Củng cố MVP','Tách Mobile UI; đồng bộ tài liệu; xử lý lỗi storage/network rõ ràng.','Regression pass; hướng dẫn mới chạy lại được từ workspace sạch.'),
 ('C. Staging cloud','Firebase cloud, HTTPS API, quản trị secrets, giám sát, backup/restore.','Thử end-to-end qua Internet trên hai thiết bị và kiểm tra phục hồi.'),
 ('D. Tối ưu và phát hành','Query/phân trang, TTL, load test; development build GPS nền nếu cần.','Ngưỡng tải/độ trễ/pin do nhóm xác lập được kiểm chứng trước phát hành.')])
p('Đây là lộ trình đề xuất, không phải lịch đã cam kết. Chưa có dữ liệu nguồn lực, ngân sách và deadline để ước lượng chính xác số tuần hoặc chi phí. Không gán tỷ lệ hoàn thành tổng thể khi chưa thống nhất baseline yêu cầu.')
h('10.3. Mở rộng có chọn lọc')
p('Nhóm chức năng geofence, tự phát hiện đến nơi, quản trị nhóm và push nền có thể tăng giá trị sau khi nền GPS, đồng bộ và quyền được kiểm chứng thực địa. Không nên dùng số lượng chức năng mới để thay thế việc giải quyết độ tin cậy và khả năng vận hành.')

chapter('11. Hướng dẫn vận hành và kịch bản bảo vệ')
h('11.1. Khởi chạy từ thư mục gốc')
table(['Bước','Lệnh / thao tác'],[
 ('Cài đặt','npm.cmd --prefix web ci; npm.cmd --prefix mobile ci (chạy từng lệnh).'),
 ('Build Web','npm.cmd run build'),
 ('Web SQLite độc lập','npm.cmd run server → http://127.0.0.1:3001'),
 ('Web–Mobile Firebase','npm.cmd run firebase:demo → http://127.0.0.1:3002/?mode=firebase'),
 ('Mobile','Terminal khác: npm.cmd run mobile; Expo Go tương thích SDK 58, cùng Wi-Fi.'),
 ('Kiểm tra lại','npm.cmd test; npm.cmd run test:mobile; npm.cmd run test:e2e; npm.cmd run test:firebase.'),
 ('Bundle Android','npm.cmd run build:mobile; đây là export bundle, chưa tạo APK phát hành.')])
p('Các lệnh trong bảng cần chạy riêng theo terminal phù hợp. Node >=24.13; Java >=21 cho Emulator. Web Firebase/API 3002, Auth 9099, Firestore 8085, UI 4000, Metro 8081. Điện thoại dùng IP LAN của máy tính, không dùng localhost. Không đưa mật khẩu demo vào slide hoặc dùng làm mật khẩu vận hành.')
h('11.2. Kịch bản trình diễn gợi ý, khoảng 10–12 phút')
table(['Thời lượng đề xuất','Nội dung','Điểm cần chứng minh'],[
 ('1 phút','Bài toán và vai trò Web–Mobile','Web quan sát, Mobile thu GPS, server quyết định quyền.'),
 ('2 phút','Mobile bắt đầu chuyến; Web nhận lời mời vị trí','Pending không thấy dữ liệu; accepted thấy marker.'),
 ('2 phút','Cấp thêm đúng tuyến; pause/resume','Vị trí khác tuyến; không nối qua khoảng không ghi.'),
 ('2 phút','Ngắt/bật mạng; đồng bộ; kết thúc','Outbox giữ điểm; không trùng; finish đợi ACK.'),
 ('2 phút','Chia sẻ lịch sử, replay, export và thu hồi','Live không tự cấp history; export bị chặn sau revoke.'),
 ('1–3 phút','Kết quả kiểm thử và giới hạn','Nêu đúng bằng chứng; chưa tuyên bố GPS nền/cloud/thiết bị đã đạt.')])
h('11.3. Chuẩn bị và phương án dự phòng')
p('Dùng hai tài khoản ở hai browser context hoặc Web–Mobile để tránh cookie chung origin. Kiểm tra đúng chế độ Firebase trước khi bắt đầu; chuẩn bị sẵn dữ liệu mẫu và ảnh giao diện nếu Wi-Fi/GPS không ổn định, đồng thời ghi rõ phần nào là mô phỏng. Khi dừng Emulator dùng Ctrl+C và chờ xác nhận snapshot đã lưu. Không reset database hoặc xóa AsyncStorage khi còn điểm chưa gửi.')

chapter('12. Kết luận và tài liệu tham chiếu')
h('12.1. Kết luận')
p('JourneyLink đã hình thành một MVP Web–Mobile có mô hình nghiệp vụ rõ ràng, luồng hành trình khép kín và kiểm soát quyền tại máy chủ. Các kết quả nổi bật là phân tách vị trí/tuyến/lịch sử, lời mời có hướng và thời hạn, replay/analytics nhất quán, cùng outbox chống mất/trùng khi gửi lại. Cấu trúc Web/Mobile riêng và bộ kiểm thử nhiều tầng hỗ trợ trình diễn, bảo trì và mở rộng.')
p('Mức độ hoàn thiện hiện tại phù hợp đánh giá một đồ án có triển khai và bằng chứng kiểm thử. Các khoảng trống lớn vẫn nằm ở thiết bị thực, GPS nền, vận hành cloud và tải. Bước tiếp theo cần ưu tiên đo lường thực địa và củng cố nền tảng trước khi tăng số lượng chức năng hoặc công bố khả năng phục vụ production.')
h('12.2. Danh mục nguồn nội bộ')
refs=[
 ('S01','README.md; web/README.md; mobile/README.md','Cấu trúc, vai trò, lệnh chạy, phạm vi GPS/Emulator.'),
 ('S02','web/docs/TEST-RESULTS.md','Nhật ký kiểm thử theo mốc; ưu tiên cập nhật đầu tệp.'),
 ('S03','web/docs/REAL-ACCOUNTS.md','SQLite/session/API và mở rộng Firebase; có nội dung lịch sử.'),
 ('S04','web/docs/ANALYSIS.md; ARCHITECTURE.md; FEATURES.md','Lập luận thiết kế demo và tiến trình mở rộng; không dùng đoạn cũ như hiện trạng.'),
 ('S05','web/src/domain.js; services/; state/Store.jsx','Quyền, metrics, replay, lifecycle, persistence và adapters.'),
 ('S06','web/server/app.mjs; business.mjs; firebase.mjs','Xác thực, API, projection, transaction, chunks/receipts.'),
 ('S07','mobile/App.js; mobile/src/outbox.js; firebase.js','GPS foreground, lifecycle, queue và Firebase client.'),
 ('S08','firebase/firestore.rules; firebase*.json','Deny-all trực tiếp và cấu hình Emulator.'),
 ('S09','web/tests/; mobile/tests/','Trường hợp kiểm thử được hiện thực và chạy lại.'),
 ('S10','web/docs/screenshots/; production-accounts-smoke.json','Ảnh minh họa và smoke report máy đọc được.'),
 ('S11','web/package.json; mobile/package.json','Công nghệ, ràng buộc phiên bản và scripts.'),
 ('S12','deliverables/verification.json','Tổng hợp trạng thái xác minh trong đợt lập báo cáo.')]
table(['Mã','Nguồn','Sử dụng'],refs)
p('Báo cáo phân tích trực tiếp hiện vật cục bộ; không dùng dữ liệu thị trường hoặc tuyên bố sản phẩm bên ngoài làm bằng chứng. Hướng dẫn tích hợp ngoài được giữ tại README gốc của dự án để tra cứu khi triển khai. Mọi đề xuất tương lai được ghi rõ là đề xuất.')
h('12.3. Thuật ngữ')
table(['Thuật ngữ','Diễn giải'],[('Actor','Danh tính thực hiện request được máy chủ xác thực.'),('Grant / scope','Quyền có hướng / phạm vi dữ liệu được chia sẻ.'),('Outbox / ACK','Hàng đợi lưu bền / xác nhận máy chủ đã nhận xử lý.'),('Idempotency','Gửi lại cùng yêu cầu không tạo thêm tác động nghiệp vụ.'),('Segment / gap','Đoạn ghi liên tục / khoảng không thu nhận GPS.'),('Emulator / foreground','Môi trường dịch vụ giả lập cục bộ / ứng dụng đang ở trước màn hình.')])
doc.save(OUT/'JourneyLink_Bao_cao_phan_tich_2026-11-26.docx')

# PowerPoint: native editable shapes, a consistent 16:9 grid, speaker notes.
prs=Presentation(); prs.slide_width=PI(13.333); prs.slide_height=PI(7.5)
def rect(sl,x,y,w,h,color,radius=False):
    sh=sl.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE if radius else MSO_SHAPE.RECTANGLE,PI(x),PI(y),PI(w),PI(h))
    sh.fill.solid(); sh.fill.fore_color.rgb=PC.from_string(color); sh.line.fill.background(); return sh
def txt(sl,x,y,w,h,text,size=20,color=INK,bold=False):
    sh=sl.shapes.add_textbox(PI(x),PI(y),PI(w),PI(h)); tf=sh.text_frame; tf.word_wrap=True
    tf.margin_left=0; tf.margin_right=0; tf.margin_top=0; tf.margin_bottom=0
    for i,line in enumerate(text.split('\n')):
        para=tf.paragraphs[0] if i==0 else tf.add_paragraph(); para.text=line
        para.font.name='Arial'; para.font.size=PP(size); para.font.bold=bold; para.font.color.rgb=PC.from_string(color)
        para.space_after=PP(12)
    return sh
def slide(title,kicker='JOURNEYLINK / HIỆN TRẠNG DỰ ÁN',note=''):
    sl=prs.slides.add_slide(prs.slide_layouts[6]); sl.background.fill.solid(); sl.background.fill.fore_color.rgb=PC.from_string('F6F9F7')
    rect(sl,0,0,0.15,7.5,TEAL); txt(sl,.55,.28,12,.3,kicker,10,TEAL,True)
    txt(sl,.55,.8,12.15,1.5 if '\n' in title else .9,title,29,NAVY,True)
    rect(sl,.55,7.02,12.2,.012,'CFDDD7'); txt(sl,.55,7.14,10,.2,'26.11.2026  •  Phân tích từ mã nguồn và bằng chứng kiểm thử',9,MUTED)
    txt(sl,12.1,7.12,.65,.25,f'{len(prs.slides):02}',10,TEAL,True)
    if note: sl.notes_slide.notes_text_frame.text=note
    return sl
def card(sl,x,y,w,h,num,title,body):
    rect(sl,x,y,w,h,WHITE,True); txt(sl,x+.22,y+.18,w-.44,.5,num,29,TEAL,True)
    txt(sl,x+.22,y+.85,w-.44,.7,title,21,NAVY,True); txt(sl,x+.22,y+1.65,w-.44,h-1.8,body,17,INK)
def fitpic(sl,path,x,y,w,h):
    im=Image.open(path); ratio=min(w/im.width,h/im.height); W,H=im.width*ratio,im.height*ratio
    sl.shapes.add_picture(str(path),PI(x+(w-W)/2),PI(y+(h-H)/2),width=PI(W),height=PI(H))
def bullets(sl,items,x=.65,y=2,w=11.8,size=22):
    for i,(a,b) in enumerate(items):
        yy=y+i*1.15; rect(sl,x,yy+.07,.07,.72,TEAL); txt(sl,x+.23,yy,w-.3,.42,a,size,NAVY,True); txt(sl,x+.23,yy+.48,w-.3,.65,b,size-5,MUTED)

s=slide('Hành trình được kết nối.\nQuyền riêng tư được kiểm soát.', 'JOURNEYLINK / BÁO CÁO DỰ ÁN', 'Mở đầu: hệ thống giám sát, lưu trữ và chia sẻ hành trình GPS. Phạm vi đến 26/11/2026. Thời lượng bộ trình bày gợi ý 12–15 phút; kịch bản demo riêng có trong báo cáo.')
txt(s,.65,2.9,6,1.4,'Web × Mobile\nHệ thống hành trình GPS',27,TEAL,True)
txt(s,.65,4.65,5.4,1.4,'Báo cáo hiện trạng thực hiện\nReact • React Native • Node.js • Firebase',18,MUTED)
rect(s,6.45,2,6.2,4.55,WHITE,True); fitpic(s,AS/'firebase-web-live.jpg',6.6,2.2,5.9,4.1)

s=slide('Một MVP đã kết nối đủ luồng cốt lõi',note='Đánh giá mức MVP theo mã nguồn. Không gọi là production ready. Mobile có tích hợp GPS thiết bị nhưng chưa xác nhận cảm biến trên điện thoại thật.')
card(s,.65,2,3.9,4.5,'01','Web giám sát','Bản đồ trực tiếp\nLịch sử và replay\nChia sẻ, phân tích, thông báo')
card(s,4.72,2,3.9,4.5,'02','Mobile thu GPS','GPS foreground\nOutbox bền vững\nPause / resume / finish')
card(s,8.79,2,3.9,4.5,'03','Server giữ quyền','Xác thực danh tính\nScope + thời hạn\nTransaction + chống trùng')

s=slide('Bài toán: chia sẻ đúng dữ liệu, đúng người')
bullets(s,[('Vị trí hiện tại','Biết người thân đang ở đâu mà không cần lộ toàn bộ chuyến đi.'),('Tuyến và lịch sử','Xem tiến trình hoặc phát lại một chuyến khi được cấp quyền riêng.'),('Kiểm soát có thể kiểm chứng','Lời mời, chấp nhận, hết hạn và thu hồi được thực thi ở máy chủ.')])

s=slide('Từ Web mô phỏng đến Web–Mobile',note='Các mốc từ TEST-RESULTS.md. Không có lịch sử Git trong workspace để xác nhận commit hoặc phân công cá nhân.')
for i,(date,title,body) in enumerate([('12.11','Web demo','Bản đồ • Replay\nlocalStorage • Quyền'),('MỞ RỘNG','Phạm vi rõ hơn','Geometry bám đường\nVị trí ≠ tuyến ≠ lịch sử'),('26.11','API + Mobile','SQLite • Firebase\nOutbox • Segment'),('HIỆN TẠI','Tách ứng dụng','web/ và mobile/\nKiểm thử nhiều tầng')]):
    x=.65+i*3.08; rect(s,x,2.3,2.9,.06,TEAL); txt(s,x,1.9,2.9,.3,date,13,TEAL,True); txt(s,x,2.65,2.9,.8,title,23,NAVY,True); txt(s,x,3.75,2.85,1.7,body,18,INK)

s=slide('Kiến trúc: API là điểm kiểm soát dữ liệu',note='Đọc từ App/Store/services, server/app.mjs, business.mjs, firebase.mjs và mobile/App.js. Ba chế độ độc lập; không tự đồng bộ SQLite với Firebase.')
fitpic(s,arch,.55,1.9,12.2,4.8)

s=slide('Ba chế độ dữ liệu, ba mục đích sử dụng')
card(s,.65,2,3.9,4.5,'DEMO','Trình diễn tái lập','localStorage\nGPS mô phỏng\nĐổi hồ sơ mẫu')
card(s,4.72,2,3.9,4.5,'SQLITE','Tài khoản độc lập','Cookie session\nNode + database local\nWeb / API cổng 3001')
card(s,8.79,2,3.9,4.5,'FIREBASE','Web–Mobile chung','Auth + Firestore Emulator\nBearer token + Admin API\nWeb / API cổng 3002')

s=slide('Quyền live không tự biến thành lịch sử',note='Mỗi quyền có hướng owner → viewer; accepted, còn hạn và đúng scope. Chia sẻ cả tuyến cần liveJourneyIds, không chỉ live=true. Hết hạn là trạng thái suy ra.')
fitpic(s,flow,.65,1.8,11.9,3.7)
txt(s,.8,5.75,11.7,1.15,'Vị trí  →  Tuyến hiện tại  →  Lịch sử\nMỗi lớp cần phạm vi được cấp rõ ràng.',22,TEAL,True)

s=slide('Mô hình dữ liệu xoay quanh chủ và quyền')
fitpic(s,erd,.65,1.9,12,4.8)

s=slide('Offline: lưu trước, xóa sau xác nhận',note='Outbox ghi AsyncStorage trước khi commit state. Payload sealed giữ nguyên requestId khi retry. Receipt trong Firestore transaction ngăn tác động trùng; 10.000 điểm là giới hạn queue. Tạo chuyến mới vẫn cần kết nối.')
fitpic(s,gps,.55,2,12.2,3.5)
txt(s,.8,5.75,11.8,1.15,'Mất ACK không làm gửi một payload mới.\nRestart khôi phục paused; không tự bật lại GPS.',21,TEAL,True)

s=slide('Pause không tạo một tuyến di chuyển giả')
bullets(s,[('Segment bảo toàn ý nghĩa dữ liệu','Khác segment: không nối tuyến, không cộng quãng đường qua gap.'),('Metrics có cùng nguồn dữ liệu','Haversine, thời lượng, dừng và khoảng không ghi được phân biệt.'),('Replay theo timestamp','Nội suy trong đoạn đã ghi; analytics chỉ dùng lịch sử được phép xem.')])

s=slide('Web theo dõi: vị trí đi cùng ngữ cảnh',note='Ảnh có sẵn web/docs/screenshots/firebase-web-live.png; nguồn Mobile trong bài kiểm tra là giả lập API. Đây không phải bằng chứng thử cảm biến thực địa.')
fitpic(s,AS/'firebase-web-live.jpg',.65,1.85,9.0,4.95)
txt(s,10,2.1,2.65,3.9,'Marker + tuyến\n\nĐộ mới GPS\n\nPhạm vi người xem\n\nWeb không thu GPS',18,TEAL,True)

s=slide('Lịch sử và replay giúp giải thích hành trình')
fitpic(s,AS/'production-replay.jpg',.65,1.9,8.7,4.85)
txt(s,9.7,2.2,2.95,3.9,'Lọc chuyến\n\nPlay / pause / seek\n\nXuất JSON có quyền\n\nKhông vượt scope',18,TEAL,True)

s=slide('Analytics dùng cùng logic quyền và GPS')
fitpic(s,AS/'production-analytics.jpg',.65,1.9,8.7,4.85)
txt(s,9.7,2.1,2.95,4.3,'Completed + history\n\nNhóm ngày UTC+7\n\nĐiền ngày không có chuyến\n\nSo với kỳ liền trước',18,TEAL,True)

s=slide('Quyền riêng tư được thực thi tại server',note='Firestore deny-all không thay thế kiểm tra ở API vì Admin SDK vượt Rules. Thu hồi chặn truy cập tiếp theo, không xóa được bản export người nhận đã lưu khi còn quyền.')
bullets(s,[('Xác thực actor từ session / ID token','Không tin ownerId hoặc activeUserId do client tự khai.'),('Lọc snapshot trước khi trả về','Không chỉ ẩn UI; quyền vị trí không nhận tuyến và điểm đến.'),('Thu hồi và export kiểm tra lại quyền','API chặn ngay; UI theo polling. Firestore client bị chặn truy cập trực tiếp.')])

s=slide('Kết quả xác minh: nhiều tầng, đúng phạm vi',note='Số lượng test không phải coverage hay phần trăm hoàn thành. Các trạng thái trong slide được tổng hợp tại deliverables/verification.json. GPS đầu vào trong kiểm thử tích hợp là giả lập.')
for i,(num,title,body) in enumerate([('20/20','Logic + API','Node tests / SQLite'),('5/5','Mobile outbox','ACK • Restart • Offline'),(status.get('e2e_short','27/27'),'E2E Chromium','UI • Quyền • Responsive')]):
    card(s,.65+i*4.07,2,3.9,3.25,num,title,body)
txt(s,.8,5.65,11.8,.9,'Web build: đạt  •  Production smoke: 14 màn hình, 0 pageerror\nFirebase integration và Android bundle: xem trạng thái xác minh trong báo cáo.',17,INK)

s=slide('Giới hạn cần trình bày thẳng thắn')
card(s,.65,2,3.9,4.5,'THIẾT BỊ','Chưa kiểm chứng','Cảm biến GPS thực địa\nPin và mạng kéo dài\nGPS nền / màn hình khóa')
card(s,4.72,2,3.9,4.5,'VẬN HÀNH','Chưa triển khai','Firebase cloud + HTTPS\nTải lớn và SLA\nAPK phát hành')
card(s,8.79,2,3.9,4.5,'CẢNH BÁO','SOS thử nghiệm','Thông báo in-app\nChưa FCM / SMS\nChưa delivery cứu hộ')

s=slide('Ưu tiên tiếp theo: độ tin cậy trước mở rộng')
bullets(s,[('1. Xác nhận trên Android thật','Đo GPS, pin, pause/restart/offline và thời gian đồng bộ đầu cuối.'),('2. Củng cố cấu trúc và vận hành','Tách Mobile module, thống nhất tài liệu, staging HTTPS và backup.'),('3. Tối ưu khi có số liệu tải','Query theo actor, phân trang, TTL receipts, giám sát chi phí và load test.')])

s=slide('Kịch bản demo: một chuyến, hai người, ba quyền',note='Kịch bản 10–12 phút ở chương 11. Dùng hai tài khoản/contexts; đúng chế độ Firebase. Nếu dùng dữ liệu mô phỏng phải nêu rõ. Không trình diễn thông tin mật khẩu trên màn hình lớn.')
for i,(a,b) in enumerate([('GHI GPS','Mobile bắt đầu chuyến'),('CHẤP NHẬN','Web nhận lời mời vị trí'),('CẤP TUYẾN','Đúng chuyến đang chạy'),('OFFLINE','Giữ điểm → đồng bộ lại'),('LỊCH SỬ','Kết thúc → replay'),('THU HỒI','Chặn xem và xuất JSON')]):
    x=.7+(i%3)*4.08; y=2+(i//3)*2.1
    rect(s,x,y,3.85,1.75,WHITE,True); txt(s,x+.18,y+.16,3.5,.4,f'{i+1:02}  {a}',19,TEAL,True); txt(s,x+.18,y+.8,3.45,.75,b,17,INK)

s=slide('MVP có nền tảng tốt để tiếp tục kiểm chứng',note='Kết luận: hoàn thành luồng MVP, còn các cổng xác nhận thực địa/cloud/tải trước production. Tài liệu phân tích dựa trên nguồn cục bộ, không khẳng định tỷ lệ hoàn thành học phần.')
txt(s,.8,2.1,11.8,1.4,'Đã kết nối hành trình, quyền chia sẻ\nvà kiểm thử thành một luồng thống nhất.',29,TEAL,True)
txt(s,.8,4,11.4,1.25,'Giá trị kỹ thuật: scope rõ ràng, server kiểm soát quyền,\noutbox bền vững và dữ liệu nhất quán giữa các màn hình.',23,INK)
txt(s,.8,5.8,11.6,.7,'Bước tiếp theo: thiết bị thật → staging → đo tải → phát hành.',23,NAVY,True)

s=slide('Phụ lục: nguồn và cách xác minh',note='Slide phụ lục để trả lời hội đồng; không cần trình bày toàn bộ. Báo cáo DOCX chứa ma trận truy vết và diễn giải đầy đủ.')
bullets(s,[('Hiện trạng và phạm vi','README.md • mobile/README.md • web/docs/TEST-RESULTS.md'),('Nghiệp vụ và dữ liệu','web/src/domain.js • web/server/business.mjs • firebase.mjs • outbox.js'),('Bằng chứng chạy lại','web/tests/ • mobile/tests/ • production-accounts-smoke.json • deliverables/verification.json')],size=21)

prs.save(OUT/'JourneyLink_Slide_bao_cao_2026-11-26.pptx')
print('Created DOCX and PPTX:', len(prs.slides),'slides')
