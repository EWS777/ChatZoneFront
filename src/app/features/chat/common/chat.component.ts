import { AfterViewInit, Component, DestroyRef, ElementRef, HostListener, inject, OnDestroy, OnInit, signal, ViewChild } from '@angular/core';
import { FormControl, FormGroup, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { DatePipe, NgClass } from '@angular/common';
import { QuickMessageService } from '../../profile/quick-messages/quick-message.service';
import { QuickMessage } from '../../profile/quick-messages/quick-message';
import { Router } from '@angular/router';
import { FindPerson } from '../../main/find-person';
import { BlockedUserService } from '../../profile/blocked-users/blocked-user.service';
import { SingleChatService } from '../single-chat.service';
import { BaseChatService } from '../abstract/base-chat.service';
import { Group, UpdateGroupRequest } from '../group';
import { AgeList } from '../../profile/filter/enums/age-list';
import { ThemeList } from '../../profile/filter/enums/theme-list';
import { GroupMemberService } from '../group-member/group-member.service';
import { GroupMember } from '../group-member/group-member';
import { GroupChatService } from '../group-chat.service';
import { MessageService } from '../messages/message.service';
import { GetMessageRequest } from '../messages/get-message-request';
import { firstValueFrom } from 'rxjs';
import { BlockedGroupMemberService } from '../blocked-group-member.service';
import { ChatPersonInfo } from '../chat-person-info';
import { ChatService } from '../chat.service';
import { CommonValidator } from '../../../shared/validation/CommonValidator';
import { MainService } from '../../main/main.service';
import { HttpXsrfTokenExtractor } from '@angular/common/http';
import { environment } from '../../../../environments/environment';
import { DropdownSelectComponent } from '../../../shared/dropdown/dropdown-select.component';
import { InfiniteScrollDirective } from '../../../shared/directive/infinite-scroll.directive';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { LocationService } from '../../../shared/location/location.service';
import { CityOptions } from '../../../shared/location/city-options';
import { MessageInfo } from '../messages/message-info';

interface HubError {
  message?: string;
}

@Component({
  selector: 'app-chat',
  imports: [
    FormsModule,
    NgClass,
    ReactiveFormsModule,
    DatePipe,
    DropdownSelectComponent,
    InfiniteScrollDirective
  ],
  templateUrl: './chat.component.html',
  standalone: true,
  styleUrl: './chat.component.css'
})
export class ChatComponent implements OnInit, AfterViewInit, OnDestroy {
  chatService = inject(ChatService)
  blockedGroupMemberService = inject(BlockedGroupMemberService)
  groupMemberService = inject(GroupMemberService)
  groupChatService = inject(GroupChatService)
  singleChatService = inject(SingleChatService)
  baseChatService = inject(BaseChatService)
  mainService = inject(MainService)
  router = inject(Router)
  messageService = inject(MessageService)
  locationService = inject(LocationService)
  commonError: string = ''
  commonErrorUpdateChat: string = ''
  commonErrorBlockGroupMember: string = ''
  commonErrorSetNewAdmin: string = ''
  commonErrorDeleteGroupChat: string = ''
  commonErrorGetGroupMembers: string = ''
  titleError: string = ''
  messages: MessageInfo[] = [];
  currentMessageControl = new FormControl(null, [
    CommonValidator.required,
    CommonValidator.minLength(1),
    CommonValidator.maxLength(1024),
  ])
  updateGroupForm = new FormGroup({
    title: new FormControl('', [
      CommonValidator.required,
      CommonValidator.minLength(1),
      CommonValidator.maxLength(50),
    ]),
    country: new FormControl<number | null>(null),
    city: new FormControl<number | null>(null),
    age: new FormControl<number | null>(null),
    lang: new FormControl<number | null>(null),
    idGroup: new FormControl<number | null>(null),
    isAdmin: new FormControl<boolean | null>(null),
    personCount: new FormControl<number | null>(null)
  })
  quickMessageList: QuickMessage[] | null = null
  chatPersonInfo: ChatPersonInfo = {
    idPerson: null,
    idGroup: null,
    isSingleChat: null,
    idPartnerPerson: null,
    isSentMessage: null,
    partnerUsername: null,
    search: null
  }
  groupMembers: GroupMember[] = []
  isOtherPersonLeft = signal<boolean>(false)
  isShowNewFinder = signal<boolean>(false)
  isDisconnect = signal<'exit' | 'skip' | null>(null)
  isActivateSettings = signal<boolean>(false)
  isPersonBlocked = signal<boolean>(false)
  isGroupMember = signal<boolean>(false)
  isAdminStatusInfo = signal<boolean>(false)
  isConfirmDeleteGroup = signal<boolean>(false)
  idMemberToBlock = signal<number | null>(null)
  isDeleteGroupStatus = signal<boolean>(false)
  isNewAdminNotification = signal<boolean>(false)
  isShowQuickMessages = signal<boolean>(false)
  filter: FindPerson = {
    connectionId: '',
    theme: null,
    idCountry: null,
    idCity: null,
    age: null,
    yourGender: null,
    idLanguage: null,
    partnerGender: null,
    isSearchAgain: true,
    isFindRandomPerson: false
  }
  isLoadingHistory: boolean = false
  isAllMessagesLoaded: boolean = false
  skipMessage: number = 0
  isUserAtBottom = true;
  countryList = toSignal(this.locationService.countryItems(), { initialValue: [] });
  cityOptions = new CityOptions(this.locationService, this.updateGroupForm.controls.country, this.updateGroupForm.controls.city, inject(DestroyRef));
  ageList = this.enumToKeyValue(AgeList);
  langList = toSignal(this.locationService.languageItems(), { initialValue: [] });
  private quickMessageService = inject(QuickMessageService)
  private blockedPersonService = inject(BlockedUserService)
  private tokenExtractor = inject(HttpXsrfTokenExtractor)
  private readonly destroyRef = inject(DestroyRef);
  @ViewChild('chatContainer') private chatContainer!: ElementRef

  readonly takePerson = 10
  isLoading = signal<boolean>(false)
  hasNextPage = signal<boolean>(true)
  lastCrusor = signal<string | Date | null>(null)
  lastCursorId = signal<number | null>(null)

  @HostListener('window:beforeunload')
  unloadHandler() {
    if (this.isShowNewFinder()) {
      const url = `${environment.apiUrl}Search/cancel`
      const xsrfToken = this.tokenExtractor.getToken()

      const headers: HeadersInit = {
        'Content-Type': 'application/json'
      };

      if (xsrfToken) {
        headers['X-XSRF-TOKEN'] = xsrfToken;
      }

      void fetch(url, { method: 'POST', headers: headers, body: JSON.stringify({}), keepalive: true, credentials: "include" });
    }
  }

  async ngOnInit() {
    this.baseChatService.receiveMessage()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(data => {
      this.messages.push(data)

      requestAnimationFrame(() => {
        if (this.isUserAtBottom) {
          this.scrollToBottom();
        }
      })
    })

    await this.baseChatService.startConnect()

    this.chatPersonInfo = await firstValueFrom(this.chatService.getChatPersonInfo())
    if (this.chatPersonInfo.idGroup === null) await this.router.navigate([''])
    await this.loadPreviousMessages();
    this.scrollToBottom()

    this.quickMessageService.getQuickMessages().subscribe({
      next: value => {
        this.quickMessageList = value
      },
      error: () => {}
    })

    if (this.chatPersonInfo.isSingleChat) {
      this.singleChatService.personLeftChat(() => this.isOtherPersonLeft.set(true))
    } else {
      await this.groupChatService.startConnect()
      this.chatService.getGroup(this.chatPersonInfo.idGroup!).subscribe({
        next: value => {
          this.setGroupForm(value)
          this.updateGroupForm.patchValue({
            idGroup: this.chatPersonInfo.idGroup,
            isAdmin: value.isAdmin
          });
        },
        error: () => {}
      })

      this.groupChatService.setNewAdmin().pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
        this.isGroupMember.set(false)
        this.chatService.getGroup(this.chatPersonInfo.idGroup!).subscribe(group => {
          this.updateGroupForm.controls.isAdmin.setValue(group.isAdmin)
        })
        this.isNewAdminNotification.set(true)
      })

      this.groupChatService.notifyDeleteGroup().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: () => {
          this.isDeleteGroupStatus.set(true)
        }
      })

      this.groupChatService.blockedGroupMember().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: () => {
          this.router.navigate(['/groups'], {
            state: { isGroupMemberBlocked: true }
          })
        }
      })

      this.groupChatService.updateGroupChat().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: value => this.setGroupForm(value)
      })
    }
  }

  groupTags: { country: string | null, city: string | null, language: string | null } = { country: null, city: null, language: null }

  private setGroupForm(group: Group) {
    this.updateGroupForm.patchValue({ title: group.title, age: group.age, lang: group.language?.id ?? null })
    this.cityOptions.setValue(group.country, group.city)
    this.groupTags = { country: group.country?.name ?? null, city: group.city?.name ?? null, language: group.language?.name ?? null }
  }

  get chatTags(): string[] {
    const label = (list: Record<number, string>, value: number | null | undefined) =>
      value === null || value === undefined ? null : (list[value] ?? null)

    if (this.chatPersonInfo.isSingleChat) {
      const search = this.chatPersonInfo.search
      return [
        this.chatPersonInfo.partnerUsername,
        label(ThemeList, search?.theme),
        label(AgeList, search?.age),
        search?.country?.name ?? null,
        search?.city?.name ?? null,
        search?.language?.name ?? null
      ].filter((tag): tag is string => !!tag)
    }

    const group = this.updateGroupForm.getRawValue()
    return [
      group.title,
      label(AgeList, group.age),
      this.groupTags.country,
      this.groupTags.city,
      this.groupTags.language
    ].filter((tag): tag is string => !!tag)
  }

  ngOnDestroy(): void {
    this.singleChatService.offPersonLeftChat()
  }

  ngAfterViewInit(): void {
    this.scrollToBottom()
  }

  async onScroll() {
    const el = this.chatContainer.nativeElement;
    const scrollTop = el.scrollTop;

    if (scrollTop < 100 && !this.isLoadingHistory && !this.isAllMessagesLoaded) {
      await this.loadPreviousMessages();
    }

    const threshold = 150;
    const position = el.scrollTop + el.clientHeight;
    const height = el.scrollHeight;

    this.isUserAtBottom = (height - position) <= threshold;
  }

  async sendMessage() {
    this.commonError = ''
    if (this.currentMessageControl.invalid) {
      this.currentMessageControl.markAsTouched();
      return;
    }
    const message = (this.currentMessageControl.value || '').trim()

    const idGroup = this.chatPersonInfo.idGroup;
    const isSingleChat = this.chatPersonInfo.isSingleChat;

    if (idGroup === null || idGroup === undefined || isSingleChat === null || isSingleChat === undefined) {
      this.commonError = 'Chat data is incomplete. Cannot send message.';
      return;
    }

    try {
      await this.baseChatService.sendMessage(idGroup, message, isSingleChat)
      this.currentMessageControl.reset()
      this.chatPersonInfo.isSentMessage = true
      requestAnimationFrame(() => {
        if (this.isUserAtBottom) {
          this.scrollToBottom();
        }
      })
    } catch (err: unknown) {
      this.commonError = this.getHubErrorMessage(err)
    }
  }

  async sendQuickMessage(message: string) {
    this.commonError = ''
    try {
      await this.baseChatService.sendMessage(this.chatPersonInfo.idGroup!, message, this.chatPersonInfo.isSingleChat!)
      this.chatPersonInfo.isSentMessage = true
    } catch (err: unknown) {
      this.commonError = this.getHubErrorMessage(err)
    }
  }

  private getHubErrorMessage(err: unknown): string {
    const hubError = err as HubError
    if (hubError && typeof hubError.message == 'string') {
      const prefix = "HubException: "
      const index = hubError.message.indexOf(prefix)
      return index !== -1 ? hubError.message.substring(index + prefix.length) : hubError.message.replace('Error: ', '')
    }
    return 'Unhandled exception. To repair'
  }

  async exitChat(isExit: boolean) {
    // The chat is already finished on the server (partner left or was blocked): nothing to finish.
    if (this.chatPersonInfo.isSingleChat && this.isOtherPersonLeft()) {
      this.isDisconnect.set(null)
      if (isExit) this.router.navigate([''])
      else this.findNewPerson()
      return
    }
    if (this.chatPersonInfo.isSingleChat) {
      this.chatService.finishSingleChat(this.chatPersonInfo.idGroup!).subscribe({
        next: () => {
          if (isExit) this.router.navigate([''])
          else {
            this.isDisconnect.set(null)
            this.findNewPerson()
          }
        }
      })
    } else {
      if (!this.updateGroupForm.controls.isAdmin.value) {
        this.groupMemberService.deleteFromGroup(this.chatPersonInfo.idGroup!).subscribe({
          next: async () => {
            this.router.navigate(['/']).then()
          },
          error: () => {}
        })
      } else {
        this.isAdminStatusInfo.set(true)
      }
    }
  }

  deleteGroupChat() {
    this.chatService.deleteGroup(this.chatPersonInfo.idGroup!).subscribe({
      next: () => {
        this.router.navigate(['/']).then()
      },
      error: err => {
        this.commonErrorDeleteGroupChat = err.error?.title || 'Unhandled exception. To repair'
      }
    })
  }

  closeAdminStatusInfo() {
    this.isAdminStatusInfo.set(false)
    this.isConfirmDeleteGroup.set(false)
    this.commonErrorDeleteGroupChat = ''
    this.isDisconnect.set(null)
  }

  changeIsDisconnectStatus(type: 'exit' | 'skip' | null) {
    this.isDisconnect.set(type)
  }

  findNewPerson() {
    this.isShowNewFinder.set(true)
    this.filter.connectionId = this.baseChatService.connectionId
    this.filter.isSearchAgain = true
    this.singleChatService.startSearchSingleChat(this.filter)
      .catch(() => {
        this.isShowNewFinder.set(false)
      });
  }

  blockPerson() {
    this.blockedPersonService.createBlockedPerson(this.chatPersonInfo.idPartnerPerson!).subscribe({
      next: () => {
        this.isPersonBlocked.set(true)
        this.isActivateSettings.set(false)
      },
      error: () => {}
    })
  }

  updateGroupData() {
    this.commonErrorUpdateChat = ''
    if (this.updateGroupForm.invalid) {
      this.updateGroupForm.markAllAsTouched()
      return
    }
    this.updateGroupForm.controls.title.setValue(this.updateGroupForm.value.title!)
    const rawValue = this.updateGroupForm.getRawValue()
    const payload: UpdateGroupRequest = {
      idGroup: rawValue.idGroup ? +rawValue.idGroup : 0,
      title: rawValue.title!,
      idCountry: rawValue.country ?? null,
      idCity: rawValue.city ?? null,
      age: rawValue.age ? +rawValue.age : null,
      idLanguage: rawValue.lang ?? null
    };

    this.chatService.updateGroup(payload).subscribe({
      next: value => {
        this.setGroupForm(value)
        this.titleError = ''
        this.isActivateSettings.set(false)
      },
      error: (err) => {
        if (err.status === 400 && err.error && err.error.errors) {
          if (err.error.errors['Title']) this.titleError = err.error.errors['Title'][0]
        } else {
          this.commonErrorUpdateChat = err.error?.title || 'Unhandled exception. To repair'
        }
      }
    })
  }

  getGroupMembers() {
    this.groupMembers = []
    this.hasNextPage.set(true)
    this.lastCrusor.set(null)
    this.lastCursorId.set(null)
    this.commonErrorGetGroupMembers = ''
    this.isGroupMember.set(true)
    this.loadMore()
  }

  loadMore(){
    if (this.isLoading() || !this.hasNextPage()) return

    this.isLoading.set(true)

    this.groupMemberService.getUsers(this.chatPersonInfo.idGroup!, this.takePerson, this.lastCrusor(), this.lastCursorId()).subscribe({
      next: (newMembers) => {
        const items = newMembers ?? []

        this.groupMembers = [...(this.groupMembers ?? []), ...items];

        if (items.length < this.takePerson) this.hasNextPage.set(false)

        if (items.length > 0) {
          const last = items[items.length - 1]
          this.lastCrusor.set(last.joinedAt)
          this.lastCursorId.set(last.idPerson)
        }

        this.isLoading.set(false)
      },
      error: (err) => {
        this.isLoading.set(false)
        this.hasNextPage.set(false)
        this.commonErrorGetGroupMembers = err.error?.title || 'Unhandled exception. To repair'
      }
    })
  }

  setNewAdmin(idPerson: number) {
    const payload = {
      IdNewAdminPerson: idPerson,
      IdGroup: this.chatPersonInfo.idGroup!
    };
    this.groupMemberService.setNewAdmin(payload).subscribe({
      next: () => {
        this.isActivateSettings.set(false)
        this.isAdminStatusInfo.set(false)
        this.isDisconnect.set(null)
      },
      error: err => {
        this.commonErrorSetNewAdmin = err.error?.title || 'Unhandled exception. To repair'
      }
    })
  }

  blockFromGroupChat(idPerson: number) {
    const payload = {
      IdBlockedPerson: idPerson,
      IdChat: this.chatPersonInfo.idGroup!
    };
    this.blockedGroupMemberService.blockGroupMember(payload).subscribe({
      next: () => {
        this.groupMembers = this.groupMembers.filter(member => member.idPerson !== idPerson)
        this.idMemberToBlock.set(null)
      },
      error: err => {
        this.commonErrorBlockGroupMember = err.error?.title || 'Unhandled exception. To repair'
      }
    })
  }

  isMessageGrouped(currentIndex: number): boolean {
    if (currentIndex === 0) return false;

    const currentMsg = this.messages[currentIndex];
    const prevMsg = this.messages[currentIndex - 1];

    if (currentMsg.idSender !== prevMsg.idSender) {
      return false;
    }

    const currentDate = new Date(currentMsg.createdAt);
    const prevDate = new Date(prevMsg.createdAt);

    const isSameHour = currentDate.getHours() === prevDate.getHours();
    const isSameMinute = currentDate.getMinutes() === prevDate.getMinutes();

    return isSameHour && isSameMinute;
  }

  cancelFindPerson() {
    this.mainService.cancelFindPerson().subscribe({
      next: () => {
        this.router.navigate(['/']).then()
      },
      error: () => {}
    })
  }

  private scrollToBottom() {
    const el = this.chatContainer.nativeElement;
    el.scrollTop = el.scrollHeight;
  }

  private async loadPreviousMessages() {
    if (this.isLoadingHistory || this.isAllMessagesLoaded) return;

    this.isLoadingHistory = true

    const container = this.chatContainer.nativeElement
    const previousHeight = container.scrollHeight

    const messageRequest: GetMessageRequest = {
      IdPerson: this.chatPersonInfo.idPerson!,
      IdChat: this.chatPersonInfo.idGroup!,
      IsSingleChat: this.chatPersonInfo.isSingleChat!,
      SkipMessage: this.skipMessage
    }

    const messages = await firstValueFrom(this.messageService.getMessages(messageRequest))
    if (messages.message.length < 40) this.isAllMessagesLoaded = true

    this.skipMessage += messages.message.length

    this.messages = [...messages.message.reverse(), ...this.messages]

    setTimeout(() => {
      const newHeight = container.scrollHeight;
      container.scrollTop = newHeight - previousHeight;
      this.isLoadingHistory = false;
    });
  }

  private enumToKeyValue(enumObj: any) {
    return Object.keys(enumObj)
      .filter(k => isNaN(Number(k)))
      .map(name => ({ label: name, value: enumObj[name] }))
      .filter(item => item.value !== 0);
  }
}
